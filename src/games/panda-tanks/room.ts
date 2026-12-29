/**
 * Panda Tanks online: pure room rules (no I/O). The room server
 * (party/server.ts, class TankRoom) keeps the lobby and the result here and
 * relays the live match messages without storing them: the guest's controls
 * ("input") go to the host, whose browser runs the world, and the host's
 * world snapshots ("snap") go to everyone else.
 *
 * Seats have public keys "p0" and "p1" (tank 0 and tank 1); player ids stay
 * secret. Anyone joining after two players watches.
 */
import { PLAYER_COLORS, type PlayerColor } from "../colors";
import { isRoomCode } from "../jigsaw/room";
import { TARGETS, type Target } from "./engine";

export { isRoomCode };

export type TankPhase = "lobby" | "playing" | "finished";
export const COUNTDOWN_MS = 3000;
const MAX_NAME = 20;

export interface TankSeat {
  id: string;
  key: "p0" | "p1";
  name: string;
  color: PlayerColor;
  connected: boolean;
}

export interface TankResult {
  winner: "p0" | "p1";
  scores: [number, number];
  /** True when the other player left and the match was given to the one who stayed. */
  forfeit: boolean;
}

export interface TankRoomState {
  code: string;
  phase: TankPhase;
  hostId: string | null;
  seats: TankSeat[];
  target: Target;
  round: number;
  seed: number;
  startedAt: number | null;
  result: TankResult | null;
}

export interface TankRoomView {
  code: string;
  phase: TankPhase;
  you: { key: "p0" | "p1"; host: boolean } | null;
  hostKey: "p0" | "p1" | null;
  seats: { key: "p0" | "p1"; name: string; color: PlayerColor; connected: boolean }[];
  target: Target;
  round: number;
  seed: number;
  startedAt: number | null;
  result: TankResult | null;
  now: number;
}

export type TankAction =
  | { type: "join"; playerId: string; name: string }
  | { type: "settings"; target: Target }
  | { type: "start" }
  | { type: "end"; winner: "p0" | "p1"; scores: [number, number] }
  | { type: "forfeit" }
  | { type: "again" }
  | { type: "lobby" };

export interface TankResultOf {
  state: TankRoomState;
  changed: boolean;
  error?: string;
}

export function newTankRoom(code: string, seed: number): TankRoomState {
  return { code, phase: "lobby", hostId: null, seats: [], target: 5, round: 0, seed, startedAt: null, result: null };
}

const cleanName = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME) || "Player";
const isKey = (k: unknown): k is "p0" | "p1" => k === "p0" || k === "p1";

export function parseTankAction(raw: unknown): TankAction | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  switch (a.type) {
    case "join":
      return typeof a.playerId === "string" && /^[\w-]{8,64}$/.test(a.playerId) && typeof a.name === "string" && a.name.length <= 60
        ? { type: "join", playerId: a.playerId, name: a.name }
        : null;
    case "settings":
      return (TARGETS as readonly unknown[]).includes(a.target) ? { type: "settings", target: a.target as Target } : null;
    case "end": {
      const sc = a.scores;
      if (!isKey(a.winner) || !Array.isArray(sc) || sc.length !== 2 || !sc.every((n) => Number.isInteger(n) && n >= 0 && n <= 7)) return null;
      return { type: "end", winner: a.winner, scores: [sc[0], sc[1]] };
    }
    case "start":
    case "forfeit":
    case "again":
    case "lobby":
      return { type: a.type };
    default:
      return null;
  }
}

export function applyTankAction(state: TankRoomState, action: TankAction, by: string, now: number, seed: number): TankResultOf {
  const seat = state.seats.find((s) => s.id === by);
  const host = by === state.hostId;
  const fail = (error: string): TankResultOf => ({ state, changed: false, error });

  switch (action.type) {
    case "join": {
      const name = cleanName(action.name);
      if (seat) {
        const seats = state.seats.map((s) => (s.id === by ? { ...s, name, connected: true } : s));
        const hostId = state.hostId && state.seats.some((s) => s.id === state.hostId && s.connected) ? state.hostId : by;
        return { state: { ...state, seats, hostId }, changed: true };
      }
      // Later joiners (a full room, or a match on) watch.
      if (state.phase !== "lobby" || state.seats.length >= 2) return { state, changed: false };
      const key: "p0" | "p1" = state.seats.some((s) => s.key === "p0") ? "p1" : "p0";
      const color = PLAYER_COLORS.find((c) => !state.seats.some((s) => s.color === c)) ?? PLAYER_COLORS[0];
      return {
        state: { ...state, seats: [...state.seats, { id: by, key, name, color, connected: true }].sort((x, y) => x.key.localeCompare(y.key)), hostId: state.hostId ?? by },
        changed: true,
      };
    }
    case "settings":
      if (!host) return fail("Only the host can change the settings.");
      if (state.phase !== "lobby") return fail("Change the settings in the lobby.");
      return { state: { ...state, target: action.target }, changed: true };
    case "start": {
      if (!host) return fail("Only the host can start.");
      if (state.phase !== "lobby") return fail("The match has already started.");
      if (state.seats.filter((s) => s.connected).length < 2) return fail("Wait for the other player.");
      return { state: { ...state, phase: "playing", round: state.round + 1, seed, startedAt: now + COUNTDOWN_MS, result: null }, changed: true };
    }
    case "end": {
      if (state.phase !== "playing") return fail("No match is on.");
      if (!host) return fail("Only the host can end the match.");
      const i = action.winner === "p0" ? 0 : 1;
      if (action.scores[i] !== state.target || action.scores[1 - i] >= state.target) return fail("That isn't a finished match.");
      return { state: { ...state, phase: "finished", result: { winner: action.winner, scores: action.scores, forfeit: false } }, changed: true };
    }
    case "forfeit": {
      if (state.phase !== "playing") return fail("No match is on.");
      if (!seat || !seat.connected) return fail("Only a player can do that.");
      const other = state.seats.find((s) => s.id !== by);
      if (other?.connected) return fail("Your rival is still here.");
      const scores: [number, number] = seat.key === "p0" ? [state.target, 0] : [0, state.target];
      return { state: { ...state, phase: "finished", result: { winner: seat.key, scores, forfeit: true } }, changed: true };
    }
    case "again":
    case "lobby": {
      if (!host) return fail("Only the host can do that.");
      if (state.phase === "lobby") return { state, changed: false };
      if (state.phase === "playing" && action.type === "again") return fail("The match is still on.");
      const seats = state.seats.filter((s) => s.connected);
      if (action.type === "again" && seats.length === 2) return { state: { ...state, seats, phase: "playing", round: state.round + 1, seed, startedAt: now + COUNTDOWN_MS, result: null }, changed: true };
      return { state: { ...state, seats, phase: "lobby", startedAt: null, result: null }, changed: true };
    }
  }
}

/** A player's last connection closed: in the lobby the seat frees up; mid-match it waits for them. The host role moves to someone still here. */
export function disconnectTank(state: TankRoomState, id: string): TankRoomState {
  const seat = state.seats.find((s) => s.id === id);
  if (!seat) return state;
  const seats = state.phase === "lobby" ? state.seats.filter((s) => s.id !== id) : state.seats.map((s) => (s.id === id ? { ...s, connected: false } : s));
  const hostId = state.hostId === id ? (seats.find((s) => s.connected)?.id ?? null) : state.hostId;
  return { ...state, seats, hostId };
}

export function tankViewFor(state: TankRoomState, id: string, now: number): TankRoomView {
  const me = state.seats.find((s) => s.id === id);
  const hostSeat = state.seats.find((s) => s.id === state.hostId);
  return {
    code: state.code,
    phase: state.phase,
    you: me ? { key: me.key, host: me.id === state.hostId } : null,
    hostKey: hostSeat?.key ?? null,
    seats: state.seats.map(({ key, name, color, connected }) => ({ key, name, color, connected })),
    target: state.target,
    round: state.round,
    seed: state.seed,
    startedAt: state.startedAt,
    result: state.result,
    now,
  };
}

export const tankSeatOf = (state: TankRoomState, id: string) => state.seats.find((s) => s.id === id) ?? null;

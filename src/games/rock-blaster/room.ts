/**
 * Rock Blaster online versus: pure room rules (no I/O). The room server
 * (party/server.ts, class RockRoom) keeps the lobby, the round clock and the
 * results here, and relays the live flight messages (poses, the host's world
 * snapshots, crashes) without storing them.
 *
 * Each seat has a public key ("p0"…"p3") used inside the game; player ids stay
 * secret (they let a reloaded page keep its seat).
 */
import { PLAYER_COLORS, type PlayerColor } from "../colors";
import { isRoomCode } from "../jigsaw/room";

export { isRoomCode };

export type RockPhase = "lobby" | "playing" | "finished";
export const ROCK_MINUTES = [2, 3, 5] as const;
export type RockMinutes = (typeof ROCK_MINUTES)[number];
export const MAX_SHIPS = 4;
export const MIN_SHIPS = 2;
export const COUNTDOWN_MS = 3000;
/** If the host never reports the end, anyone may close the round this long after time is up. */
export const END_GRACE_MS = 4000;
const MAX_NAME = 20;

export interface RockSeat {
  id: string;
  key: string;
  name: string;
  color: PlayerColor;
  connected: boolean;
}

export interface RockResult {
  key: string;
  name: string;
  color: PlayerColor;
  score: number;
}

export interface RockRoomState {
  code: string;
  phase: RockPhase;
  hostId: string | null;
  seats: RockSeat[];
  minutes: RockMinutes;
  round: number;
  seed: number;
  startedAt: number | null;
  endsAt: number | null;
  /** Latest scores from the host's world, so the round can close without it. */
  scores: Record<string, number>;
  results: RockResult[] | null;
}

export interface RockRoomView {
  code: string;
  phase: RockPhase;
  you: { key: string; host: boolean } | null;
  hostKey: string | null;
  seats: {
    key: string;
    name: string;
    color: PlayerColor;
    connected: boolean;
  }[];
  minutes: RockMinutes;
  round: number;
  seed: number;
  startedAt: number | null;
  endsAt: number | null;
  results: RockResult[] | null;
  /** Server time when this view was made (for the round clock). */
  now: number;
}

export type RockAction =
  | { type: "join"; playerId: string; name: string }
  | { type: "settings"; minutes: RockMinutes }
  | { type: "start" }
  | { type: "end"; scores: Record<string, number> }
  | { type: "again" }
  | { type: "lobby" };

export interface RockResultOf {
  state: RockRoomState;
  changed: boolean;
  error?: string;
}

export function newRockRoom(code: string, seed: number): RockRoomState {
  return {
    code,
    phase: "lobby",
    hostId: null,
    seats: [],
    minutes: 3,
    round: 0,
    seed,
    startedAt: null,
    endsAt: null,
    scores: {},
    results: null,
  };
}

const cleanName = (name: string) =>
  name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME) || "Player";

function parseScores(raw: unknown): Record<string, number> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (
      !/^p[0-3]$/.test(k) ||
      typeof v !== "number" ||
      !Number.isFinite(v) ||
      v < 0 ||
      v > 1e9
    )
      return null;
    out[k] = Math.floor(v);
  }
  return out;
}

export function parseRockAction(raw: unknown): RockAction | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  switch (a.type) {
    case "join":
      return typeof a.playerId === "string" &&
        /^[\w-]{8,64}$/.test(a.playerId) &&
        typeof a.name === "string" &&
        a.name.length <= 60
        ? { type: "join", playerId: a.playerId, name: a.name }
        : null;
    case "settings":
      return ROCK_MINUTES.includes(a.minutes as RockMinutes)
        ? { type: "settings", minutes: a.minutes as RockMinutes }
        : null;
    case "end": {
      const scores = parseScores(a.scores);
      return scores ? { type: "end", scores } : null;
    }
    case "start":
    case "again":
    case "lobby":
      return { type: a.type };
    default:
      return null;
  }
}

/** Scores from a host snapshot, kept so the round can close without the host. */
export function noteScores(
  state: RockRoomState,
  by: string,
  raw: unknown,
): RockRoomState {
  if (state.phase !== "playing" || by !== state.hostId) return state;
  const scores = parseScores(raw);
  return scores ? { ...state, scores } : state;
}

const freeColor = (seats: RockSeat[]) =>
  PLAYER_COLORS.find((c) => !seats.some((s) => s.color === c)) ??
  PLAYER_COLORS[seats.length % 4];
const freeKey = (seats: RockSeat[]) =>
  ["p0", "p1", "p2", "p3"].find((k) => !seats.some((s) => s.key === k))!;

function finish(
  state: RockRoomState,
  scores: Record<string, number>,
): RockRoomState {
  const results = state.seats
    .map((s) => ({
      key: s.key,
      name: s.name,
      color: s.color,
      score: Math.max(scores[s.key] ?? 0, 0),
    }))
    .sort((a, b) => b.score - a.score);
  return { ...state, phase: "finished", results, scores };
}

export function applyRockAction(
  state: RockRoomState,
  action: RockAction,
  by: string,
  now: number,
  seed: number,
): RockResultOf {
  const seat = state.seats.find((s) => s.id === by);
  const host = by === state.hostId;
  const fail = (error: string): RockResultOf => ({
    state,
    changed: false,
    error,
  });

  switch (action.type) {
    case "join": {
      const name = cleanName(action.name);
      if (seat) {
        const seats = state.seats.map((s) =>
          s.id === by ? { ...s, name, connected: true } : s,
        );
        const hostId =
          state.hostId &&
          state.seats.some((s) => s.id === state.hostId && s.connected)
            ? state.hostId
            : by;
        return { state: { ...state, seats, hostId }, changed: true };
      }
      if (state.phase !== "lobby")
        return fail("This round has started. Wait for the next one.");
      if (state.seats.length >= MAX_SHIPS)
        return fail("This room is full (4 players).");
      const next: RockSeat = {
        id: by,
        key: freeKey(state.seats),
        name,
        color: freeColor(state.seats),
        connected: true,
      };
      return {
        state: {
          ...state,
          seats: [...state.seats, next],
          hostId: state.hostId ?? by,
        },
        changed: true,
      };
    }
    case "settings":
      if (!host) return fail("Only the host can change the settings.");
      if (state.phase !== "lobby")
        return fail("Change the settings in the lobby.");
      return { state: { ...state, minutes: action.minutes }, changed: true };
    case "start": {
      if (!host) return fail("Only the host can start.");
      if (state.phase !== "lobby")
        return fail("The round has already started.");
      const seats = state.seats.filter((s) => s.connected);
      if (seats.length < MIN_SHIPS)
        return fail("Wait for at least one more player.");
      const startedAt = now + COUNTDOWN_MS;
      return {
        state: {
          ...state,
          seats,
          phase: "playing",
          round: state.round + 1,
          seed,
          startedAt,
          endsAt: startedAt + state.minutes * 60_000,
          scores: {},
          results: null,
        },
        changed: true,
      };
    }
    case "end": {
      if (state.phase !== "playing" || state.endsAt === null)
        return fail("No round is on.");
      if (!seat) return fail("Only players can end the round.");
      if (host && now >= state.endsAt - 1000)
        return { state: finish(state, action.scores), changed: true };
      if (now >= state.endsAt + END_GRACE_MS)
        return { state: finish(state, state.scores), changed: true };
      return fail("The round isn't over yet.");
    }
    case "again":
    case "lobby": {
      if (!host) return fail("Only the host can do that.");
      if (state.phase === "lobby") return { state, changed: false };
      if (state.phase === "playing" && action.type === "again")
        return fail("The round is still on.");
      const seats = state.seats.filter((s) => s.connected);
      return {
        state: {
          ...state,
          seats,
          phase: "lobby",
          startedAt: null,
          endsAt: null,
          results: null,
          scores: {},
        },
        changed: true,
      };
    }
  }
}

/** A player's last connection closed. The host role moves to someone still here. */
export function disconnectRock(
  state: RockRoomState,
  id: string,
): RockRoomState {
  const seat = state.seats.find((s) => s.id === id);
  if (!seat) return state;
  const seats =
    state.phase === "lobby"
      ? state.seats.filter((s) => s.id !== id)
      : state.seats.map((s) => (s.id === id ? { ...s, connected: false } : s));
  const hostId =
    state.hostId === id
      ? (seats.find((s) => s.connected)?.id ?? null)
      : state.hostId;
  return { ...state, seats, hostId };
}

export function rockViewFor(
  state: RockRoomState,
  id: string,
  now: number,
): RockRoomView {
  const me = state.seats.find((s) => s.id === id);
  const hostSeat = state.seats.find((s) => s.id === state.hostId);
  return {
    code: state.code,
    phase: state.phase,
    you: me ? { key: me.key, host: me.id === state.hostId } : null,
    hostKey: hostSeat?.key ?? null,
    seats: state.seats.map(({ key, name, color, connected }) => ({
      key,
      name,
      color,
      connected,
    })),
    minutes: state.minutes,
    round: state.round,
    seed: state.seed,
    startedAt: state.startedAt,
    endsAt: state.endsAt,
    results: state.results,
    now,
  };
}

/** Which seat (if any) a connection flies, for relaying flight messages. */
export const seatKeyOf = (state: RockRoomState, id: string) =>
  state.seats.find((s) => s.id === id)?.key ?? null;

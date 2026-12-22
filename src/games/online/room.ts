/**
 * Online room for turn-based games (pure rules, no I/O). The room server
 * (party/server.ts, class TurnRoom) feeds client messages to `applyAction`
 * and sends each connection `viewFor(state, playerId)`.
 *
 * Moves are checked with the game's own engine, so the server is the referee.
 * Player ids are secret (they let a reloaded page keep its seat), so views
 * only ever show seat numbers.
 */
import { PLAYER_COLORS, type PlayerColor } from "../colors";
import { canAct, playerCounts, variantOf, type GameResult, type Player } from "../types";
import { onlineGame } from "./engines";

export type TurnPhase = "lobby" | "playing" | "finished";
export const MAX_NAME = 20;
/** Largest JSON a move may take (a Sea Battle fleet is about 300 characters). */
const MAX_MOVE_CHARS = 1000;

export interface TurnSeat {
  id: string;
  name: string;
  color: PlayerColor;
  connected: boolean;
}

export interface TurnRoomState {
  code: string;
  slug: string | null;
  /** The way to play the host chose (games with `meta.variants`). */
  variant?: string;
  phase: TurnPhase;
  hostId: string | null;
  seats: TurnSeat[];
  /** The engine's state while a round is on or just finished. */
  game: unknown;
  round: number;
  score: { wins: number[]; draws: number };
  result: GameResult | null;
  moves: number;
  startedAt: number | null;
  /** Bumped on every applied move, so clients can tell a new move from a resend. */
  version: number;
}

export interface TurnRoomView {
  code: string;
  slug: string | null;
  variant?: string;
  phase: TurnPhase;
  /** Your seat, or null when you are watching. */
  you: number | null;
  host: number;
  seats: { name: string; color: PlayerColor; connected: boolean }[];
  minPlayers: number;
  maxPlayers: number;
  game: unknown;
  round: number;
  score: { wins: number[]; draws: number };
  result: GameResult | null;
  moves: number;
  startedAt: number | null;
  version: number;
}

export type TurnAction =
  | { type: "join"; playerId: string; name: string; slug?: string }
  | { type: "variant"; variant: string }
  | { type: "start" }
  | { type: "move"; move: unknown }
  | { type: "rematch" }
  | { type: "lobby" };

export interface TurnResult {
  state: TurnRoomState;
  changed: boolean;
  error?: string;
}

/** The engine uses seat ids, so secret player ids never reach it. */
export const seatId = (seat: number) => `s${seat}`;

export function newTurnRoom(code: string): TurnRoomState {
  return { code, slug: null, phase: "lobby", hostId: null, seats: [], game: null, round: 0, score: { wins: [], draws: 0 }, result: null, moves: 0, startedAt: null, version: 0 };
}

const isPlayerId = (id: unknown): id is string => typeof id === "string" && /^[\w-]{6,64}$/.test(id);
const cleanName = (name: string) => name.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
const ok = (state: TurnRoomState): TurnResult => ({ state, changed: true });
const fail = (state: TurnRoomState, error: string): TurnResult => ({ state, changed: false, error });

function nextColor(seats: TurnSeat[]): PlayerColor {
  return PLAYER_COLORS.find((c) => !seats.some((s) => s.color === c)) ?? PLAYER_COLORS[seats.length % PLAYER_COLORS.length];
}

/** The host is the first connected seat if the current host is gone. */
function fixHost(s: TurnRoomState): TurnRoomState {
  const host = s.seats.find((p) => p.id === s.hostId);
  if (host?.connected) return s;
  const next = s.seats.find((p) => p.connected);
  return { ...s, hostId: next?.id ?? host?.id ?? s.seats[0]?.id ?? null };
}

export function enginePlayers(seats: { name: string; color: string }[]): Player[] {
  return seats.map((p, i) => ({ id: seatId(i), name: p.name, color: p.color }));
}

function startRound(s: TurnRoomState, now: number, round: number): TurnRoomState {
  const g = onlineGame(s.slug)!;
  const game = g.engine.setup(enginePlayers(s.seats), { firstSeat: round % s.seats.length, variant: variantOf(g.meta, s.variant, "online") });
  return { ...s, phase: "playing", game, round, result: null, moves: 0, startedAt: now, version: s.version + 1 };
}

export function applyTurnAction(s: TurnRoomState, action: TurnAction, by: string, now: number): TurnResult {
  const seat = s.seats.findIndex((p) => p.id === by);
  const isHost = by === s.hostId;
  switch (action.type) {
    case "join": {
      if (!isPlayerId(action.playerId) || action.playerId !== by) return fail(s, "Bad player id.");
      let next = s;
      if (!next.slug) {
        if (!onlineGame(action.slug)) return fail(s, "This room doesn't exist.");
        next = { ...next, slug: action.slug! };
      }
      const name = cleanName(action.name) || "Player";
      if (seat >= 0) {
        // Back again (reload or a second tab): keep the seat; the name may change in the lobby.
        const seats = next.seats.map((p, i) => (i === seat ? { ...p, connected: true, name: next.phase === "lobby" ? name : p.name } : p));
        return ok(fixHost({ ...next, seats }));
      }
      const { maxPlayers } = onlineGame(next.slug)!.meta;
      // Full, or a round is on: watch instead.
      if (next.phase !== "lobby" || next.seats.length >= maxPlayers) return next === s ? { state: s, changed: false } : ok(next);
      const seats = [...next.seats, { id: by, name, color: nextColor(next.seats), connected: true }];
      return ok(fixHost({ ...next, seats, hostId: next.hostId ?? by }));
    }
    case "variant": {
      if (!isHost) return fail(s, "Only the host can change the game.");
      if (s.phase !== "lobby") return fail(s, "The game has already started.");
      const { meta } = onlineGame(s.slug)!;
      if (variantOf(meta, action.variant, "online") !== action.variant) return fail(s, "That isn't a way to play this game.");
      return action.variant === variantOf(meta, s.variant, "online") ? { state: s, changed: false } : ok({ ...s, variant: action.variant });
    }
    case "start": {
      if (!isHost) return fail(s, "Only the host can start.");
      if (s.phase !== "lobby") return fail(s, "The game has already started.");
      const { meta } = onlineGame(s.slug)!;
      const seats = s.seats.filter((p) => p.connected);
      if (seats.length < meta.minPlayers) return fail(s, `Wait for at least ${meta.minPlayers} players.`);
      const counts = playerCounts(meta);
      if (!counts.includes(seats.length)) return fail(s, `This game needs ${counts.join(" or ")} players.`);
      return ok(startRound({ ...s, seats, score: { wins: seats.map(() => 0), draws: 0 } }, now, 0));
    }
    case "move": {
      if (s.phase !== "playing" || seat < 0) return fail(s, "It isn't your turn.");
      const { engine } = onlineGame(s.slug)!;
      const id = seatId(seat);
      let valid = false;
      try {
        valid = canAct(engine, s.game, id) && engine.isValidMove(s.game, action.move, id);
      } catch {
        valid = false;
      }
      if (!valid) return fail(s, "That move isn't allowed.");
      const game = engine.applyMove(s.game, action.move, id);
      const result = engine.getResult(game);
      let next: TurnRoomState = { ...s, game, moves: s.moves + 1, version: s.version + 1 };
      if (result.status !== "playing") {
        const winners = result.status === "win" ? result.winners.map((w) => Number(w.slice(1))) : [];
        const score =
          result.status === "draw"
            ? { ...s.score, draws: s.score.draws + 1 }
            : { ...s.score, wins: s.score.wins.map((w, i) => (winners.includes(i) ? w + 1 : w)) };
        next = { ...next, phase: "finished", result, score };
      }
      return ok(next);
    }
    case "rematch": {
      if (!isHost) return fail(s, "Only the host can start the next round.");
      if (s.phase !== "finished") return fail(s, "Finish this round first.");
      if (s.seats.some((p) => !p.connected)) return fail(s, "Someone has left. Go back to the lobby to play again.");
      return ok(startRound(s, now, s.round + 1));
    }
    case "lobby": {
      if (!isHost) return fail(s, "Only the host can do that.");
      if (s.phase === "lobby") return { state: s, changed: false };
      // Mid-round only when someone has left, so nobody can end a game they're losing.
      if (s.phase === "playing" && s.seats.every((p) => p.connected)) return fail(s, "Finish this round first.");
      const seats = s.seats.filter((p) => p.connected);
      return ok(fixHost({ ...s, phase: "lobby", seats, game: null, result: null, round: 0, score: { wins: [], draws: 0 }, moves: 0, startedAt: null, version: s.version + 1 }));
    }
  }
}

/** A player's last connection closed: leave the lobby, or keep the seat (offline) during a game. */
export function disconnectTurn(s: TurnRoomState, id: string): TurnRoomState {
  if (!s.seats.some((p) => p.id === id)) return s;
  const seats = s.phase === "lobby" ? s.seats.filter((p) => p.id !== id) : s.seats.map((p) => (p.id === id ? { ...p, connected: false } : p));
  return fixHost({ ...s, seats, hostId: seats.length === 0 ? null : s.hostId });
}

export function turnViewFor(s: TurnRoomState, playerId: string): TurnRoomView {
  const g = onlineGame(s.slug);
  const you = s.seats.findIndex((p) => p.id === playerId);
  return {
    code: s.code,
    slug: s.slug,
    ...(g?.meta.variants ? { variant: variantOf(g.meta, s.variant, "online") } : {}),
    phase: s.phase,
    you: you >= 0 ? you : null,
    host: s.seats.findIndex((p) => p.id === s.hostId),
    seats: s.seats.map(({ name, color, connected }) => ({ name, color, connected })),
    minPlayers: g?.meta.minPlayers ?? 2,
    maxPlayers: g?.meta.maxPlayers ?? 2,
    // Hidden information (e.g. Sea Battle fleets): each player gets only their own view.
    game: s.game !== null && g?.engine.viewFor ? g.engine.viewFor(s.game, you >= 0 ? seatId(you) : null) : s.game,
    round: s.round,
    score: s.score,
    result: s.result,
    moves: s.moves,
    startedAt: s.startedAt,
    version: s.version,
  };
}

export function parseTurnAction(data: unknown): TurnAction | null {
  if (!data || typeof data !== "object") return null;
  const m = data as Record<string, unknown>;
  switch (m.type) {
    case "join":
      if (typeof m.playerId !== "string" || typeof m.name !== "string") return null;
      return { type: "join", playerId: m.playerId, name: m.name, ...(typeof m.slug === "string" ? { slug: m.slug } : {}) };
    case "variant":
      return typeof m.variant === "string" && m.variant.length <= 40 ? { type: "variant", variant: m.variant } : null;
    case "start":
    case "rematch":
    case "lobby":
      return { type: m.type };
    case "move": {
      if (!("move" in m)) return null;
      const json = JSON.stringify(m.move);
      return json !== undefined && json.length <= MAX_MOVE_CHARS ? { type: "move", move: m.move } : null;
    }
    default:
      return null;
  }
}

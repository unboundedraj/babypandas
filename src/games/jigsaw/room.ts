/**
 * Jigsaw rooms (Together and Race). Pure TypeScript: the room server and the
 * tests run exactly this code. The server stores RoomState, applies client
 * messages with `applyAction`, and sends each player `viewFor(state, player)`.
 */
import { PLAYER_COLORS, type PlayerColor } from "../colors";
import { createPuzzle, dropPiece, isPieceCount, placedCount, type JigsawState, type PieceCount } from "./engine";
import { PICTURES } from "./pictures";

export type RoomMode = "together" | "race";
export type RoomPhase = "lobby" | "playing" | "finished";
export type RoomPicture = { kind: "builtin"; id: string } | { kind: "upload" };

export const MAX_ROOM_PLAYERS = 8;
export const COUNTDOWN_MS = 3000;
export const MAX_NAME = 20;
/** Uploaded pictures are JPEG data URLs; keep them well under message limits. */
export const MAX_PICTURE_CHARS = 1_600_000;
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const isRoomCode = (code: string) => new RegExp(`^[${ROOM_CODE_ALPHABET}]{5}$`).test(code);

export interface RoomPlayer {
  id: string;
  name: string;
  color: PlayerColor;
  connected: boolean;
  joinedAt: number;
}

export interface RaceResult {
  playerId: string;
  ms: number;
}

export interface RoomState {
  code: string;
  hostId: string | null;
  phase: RoomPhase;
  mode: RoomMode;
  pieces: PieceCount;
  picture: RoomPicture;
  ghost: boolean;
  seed: number;
  round: number;
  players: RoomPlayer[];
  /** Together: the one shared board. */
  shared: JigsawState | null;
  /** Race: one board per player, all from the same seed. */
  boards: Record<string, JigsawState>;
  /** Race: finishers in order. */
  results: RaceResult[];
  /** When play may begin (after the countdown). */
  startsAt: number | null;
  endedAt: number | null;
  /** Together: who is holding which piece right now (not saved). */
  held: Record<number, string>;
}

export type ClientAction =
  | { type: "join"; playerId: string; name: string }
  | { type: "configure"; mode?: RoomMode; pieces?: number; picture?: RoomPicture; ghost?: boolean }
  | { type: "start" }
  | { type: "grab"; i: number }
  | { type: "release"; i: number }
  | { type: "drop"; i: number; x: number; y: number }
  | { type: "rematch" };

export interface Result {
  state: RoomState;
  error?: string;
  /** True when the change is worth saving and broadcasting in full. */
  changed: boolean;
}

export function newRoom(code: string, seed: number): RoomState {
  return {
    code,
    hostId: null,
    phase: "lobby",
    mode: "together",
    pieces: 35,
    picture: { kind: "builtin", id: PICTURES[0].id },
    ghost: true,
    seed,
    round: 0,
    players: [],
    shared: null,
    boards: {},
    results: [],
    startsAt: null,
    endedAt: null,
    held: {},
  };
}

const cleanName = (name: unknown) =>
  typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME) : "";

const isPlayerId = (id: unknown): id is string => typeof id === "string" && /^[\w-]{6,64}$/.test(id);

function nextColor(players: RoomPlayer[]): PlayerColor {
  const used = new Set(players.map((p) => p.color));
  return PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[players.length % PLAYER_COLORS.length];
}

const connected = (s: RoomState) => s.players.filter((p) => p.connected);

/** Give the host role to the longest-connected player if the host is gone. */
function fixHost(s: RoomState): RoomState {
  const host = s.players.find((p) => p.id === s.hostId);
  if (host?.connected) return s;
  const next = connected(s).sort((a, b) => a.joinedAt - b.joinedAt)[0];
  return { ...s, hostId: next?.id ?? s.hostId };
}

/** Race ends when every connected player has finished. */
function raceOver(s: RoomState) {
  const done = new Set(s.results.map((r) => r.playerId));
  return connected(s).length > 0 && connected(s).every((p) => done.has(p.id));
}

const fail = (state: RoomState, error: string): Result => ({ state, error, changed: false });
const ok = (state: RoomState): Result => ({ state, changed: true });

export function applyAction(s: RoomState, action: ClientAction, by: string, now: number, seed: () => number): Result {
  switch (action.type) {
    case "join": {
      if (!isPlayerId(action.playerId) || action.playerId !== by) return fail(s, "Bad player id.");
      const name = cleanName(action.name) || "Player";
      const existing = s.players.find((p) => p.id === by);
      if (existing) {
        const players = s.players.map((p) => (p.id === by ? { ...p, name, connected: true } : p));
        return ok(fixHost({ ...s, players }));
      }
      if (s.players.length >= MAX_ROOM_PLAYERS) return fail(s, "This room is full (8 players).");
      const player: RoomPlayer = { id: by, name, color: nextColor(s.players), connected: true, joinedAt: now };
      let next: RoomState = { ...s, players: [...s.players, player], hostId: s.hostId ?? by };
      // Late joiners in a race get their own board from the same seed.
      if (s.phase === "playing" && s.mode === "race") next = { ...next, boards: { ...s.boards, [by]: createPuzzle(s.pieces, s.seed) } };
      return ok(fixHost(next));
    }

    case "configure": {
      if (by !== s.hostId) return fail(s, "Only the host can change the settings.");
      if (s.phase !== "lobby") return fail(s, "Settings can only change in the lobby.");
      let next = s;
      if (action.mode === "together" || action.mode === "race") next = { ...next, mode: action.mode };
      if (action.pieces !== undefined) {
        if (!isPieceCount(action.pieces)) return fail(s, "Unknown piece count.");
        next = { ...next, pieces: action.pieces };
      }
      if (action.picture) {
        const p = action.picture;
        if (p.kind === "builtin" && PICTURES.some((x) => x.id === p.id)) next = { ...next, picture: { kind: "builtin", id: p.id } };
        else if (p.kind === "upload") next = { ...next, picture: { kind: "upload" } };
        else return fail(s, "Unknown picture.");
      }
      if (typeof action.ghost === "boolean") next = { ...next, ghost: action.ghost };
      return ok(next);
    }

    case "start": {
      if (by !== s.hostId) return fail(s, "Only the host can start.");
      if (s.phase !== "lobby") return fail(s, "The game has already started.");
      const gameSeed = seed();
      const startsAt = now + COUNTDOWN_MS;
      const boards: Record<string, JigsawState> = {};
      if (s.mode === "race") for (const p of s.players) boards[p.id] = createPuzzle(s.pieces, gameSeed);
      return ok({
        ...s,
        phase: "playing",
        seed: gameSeed,
        round: s.round + 1,
        shared: s.mode === "together" ? createPuzzle(s.pieces, gameSeed) : null,
        boards,
        results: [],
        startsAt,
        endedAt: null,
        held: {},
      });
    }

    case "grab":
    case "release": {
      if (s.phase !== "playing" || s.mode !== "together" || !s.shared) return { state: s, changed: false };
      const i = action.i;
      if (!Number.isInteger(i) || i < 0 || i >= s.shared.pos.length || s.shared.placedBy[i] !== null) return { state: s, changed: false };
      const holder = s.held[i];
      if (action.type === "grab") {
        if (holder && holder !== by) return fail(s, "Someone else is holding that piece.");
        // one piece per player at a time
        const held = Object.fromEntries(Object.entries(s.held).filter(([, p]) => p !== by));
        return { state: { ...s, held: { ...held, [i]: by } }, changed: false };
      }
      if (holder !== by) return { state: s, changed: false };
      const held = { ...s.held };
      delete held[i];
      return { state: { ...s, held }, changed: false };
    }

    case "drop": {
      if (s.phase !== "playing") return fail(s, "The game isn't running.");
      if (s.startsAt !== null && now < s.startsAt) return fail(s, "Wait for the countdown.");
      if (!s.players.some((p) => p.id === by)) return fail(s, "Join the room first.");
      const to = { x: action.x, y: action.y };
      if (s.mode === "together" && s.shared) {
        const holder = s.held[action.i];
        if (holder && holder !== by) return fail(s, "Someone else is holding that piece.");
        const shared = dropPiece(s.shared, action.i, to, by, now);
        const held = { ...s.held };
        delete held[action.i];
        if (shared === s.shared) return { state: { ...s, held }, changed: false };
        const done = shared.finishedAt !== null;
        return ok({ ...s, shared, held, phase: done ? "finished" : s.phase, endedAt: done ? now : null });
      }
      const board = s.boards[by];
      if (!board) return fail(s, "No board for you in this race.");
      const next = dropPiece(board, action.i, to, by, now);
      if (next === board) return { state: s, changed: false };
      let state: RoomState = { ...s, boards: { ...s.boards, [by]: next } };
      if (next.finishedAt !== null && !s.results.some((r) => r.playerId === by)) {
        state = { ...state, results: [...s.results, { playerId: by, ms: now - (s.startsAt ?? now) }] };
        if (raceOver(state)) state = { ...state, phase: "finished", endedAt: now };
      }
      return ok(state);
    }

    case "rematch": {
      if (by !== s.hostId) return fail(s, "Only the host can start a rematch.");
      if (s.phase === "lobby") return { state: s, changed: false };
      return ok({ ...s, phase: "lobby", shared: null, boards: {}, results: [], startsAt: null, endedAt: null, held: {} });
    }
  }
}

/** A player's connection dropped: keep their seat (they may reconnect), free their pieces, hand over host. */
export function disconnect(s: RoomState, playerId: string, now: number): RoomState {
  const players = s.players.map((p) => (p.id === playerId ? { ...p, connected: false } : p));
  const held = Object.fromEntries(Object.entries(s.held).filter(([, p]) => p !== playerId));
  let next = fixHost({ ...s, players, held });
  if (next.phase === "playing" && next.mode === "race" && raceOver(next)) next = { ...next, phase: "finished", endedAt: now };
  return next;
}

/** What one player receives: their own race board, everyone else's progress only. */
export interface RoomView {
  code: string;
  you: string;
  hostId: string | null;
  phase: RoomPhase;
  mode: RoomMode;
  pieces: PieceCount;
  picture: RoomPicture;
  ghost: boolean;
  seed: number;
  round: number;
  players: RoomPlayer[];
  startsAt: number | null;
  endedAt: number | null;
  /** Together: shared board; Race: your board. */
  board: JigsawState | null;
  /** Placed pieces per player (Race: on their board; Together: pieces they placed). */
  progress: Record<string, number>;
  results: RaceResult[];
  held: Record<number, string>;
}

export function viewFor(s: RoomState, you: string): RoomView {
  const progress: Record<string, number> = {};
  if (s.mode === "race") for (const [id, b] of Object.entries(s.boards)) progress[id] = placedCount(b);
  else if (s.shared) for (const p of s.shared.placedBy) if (p) progress[p] = (progress[p] ?? 0) + 1;
  return {
    code: s.code,
    you,
    hostId: s.hostId,
    phase: s.phase,
    mode: s.mode,
    pieces: s.pieces,
    picture: s.picture,
    ghost: s.ghost,
    seed: s.seed,
    round: s.round,
    players: s.players,
    startsAt: s.startsAt,
    endedAt: s.endedAt,
    board: s.mode === "together" ? s.shared : (s.boards[you] ?? null),
    progress,
    results: s.results,
    held: s.held,
  };
}

/** Parse and validate one message from a client (never trust the network). */
export function parseClientAction(raw: unknown): ClientAction | { type: "move"; i: number; x: number; y: number } | { type: "picture"; data: string } | null {
  if (typeof raw !== "object" || raw === null) return null;
  const m = raw as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  switch (m.type) {
    case "join":
      return typeof m.playerId === "string" && typeof m.name === "string" ? { type: "join", playerId: m.playerId, name: m.name } : null;
    case "configure": {
      const out: ClientAction & { type: "configure" } = { type: "configure" };
      if (m.mode === "together" || m.mode === "race") out.mode = m.mode;
      if (num(m.pieces) !== null) out.pieces = m.pieces as number;
      if (typeof m.ghost === "boolean") out.ghost = m.ghost;
      const p = m.picture as Record<string, unknown> | undefined;
      if (p && p.kind === "builtin" && typeof p.id === "string") out.picture = { kind: "builtin", id: p.id };
      if (p && p.kind === "upload") out.picture = { kind: "upload" };
      return out;
    }
    case "start":
    case "rematch":
      return { type: m.type };
    case "grab":
    case "release":
      return Number.isInteger(m.i) ? { type: m.type, i: m.i as number } : null;
    case "drop":
    case "move": {
      const x = num(m.x);
      const y = num(m.y);
      return Number.isInteger(m.i) && x !== null && y !== null ? { type: m.type, i: m.i as number, x, y } : null;
    }
    case "picture":
      return typeof m.data === "string" && m.data.startsWith("data:image/jpeg;base64,") && m.data.length <= MAX_PICTURE_CHARS
        ? { type: "picture", data: m.data }
        : null;
    default:
      return null;
  }
}

/**
 * Who's That Panda? rules: plain TypeScript, no React or browser code, so the
 * room server runs the same engine as referee.
 *
 * - Both players secretly pick one of the 24 pandas (at the same time online).
 * - Take turns. On your turn ask one yes/no question, or name the rival's
 *   panda: right wins, wrong loses.
 * - "list": questions come from a list and the game answers truthfully,
 *   flipping down the pandas the answer rules out.
 * - "chat": type any question; the rival taps Yes or No, and you flip pandas
 *   down yourself.
 * - Secrets: `viewFor` hides the rival's panda until the game is over.
 */
import type { GameEngine, GameResult, Player, PlayerId, SetupOptions } from "../types";
import { FACES, questionById } from "./faces";

export type Seat = 0 | 1;
export type Variant = "list" | "chat";
export const MAX_QUESTION = 120;

export type WhoMove =
  | { type: "pick"; face: number }
  | { type: "ask"; q: string }
  | { type: "ask"; text: string }
  | { type: "answer"; yes: boolean }
  | { type: "flip"; face: number }
  | { type: "guess"; face: number };

export interface Asked {
  by: Seat;
  /** A question from the list, or typed. */
  q?: string;
  text: string;
  yes: boolean;
}

export interface WhoState {
  players: [PlayerId, PlayerId];
  variant: Variant;
  /** Face ids in the order they sit on the board (the same for both players). */
  order: number[];
  /** Each player's secret panda (null: not picked yet, or hidden from you). */
  secret: [number | null, number | null];
  /** Pandas each player has flipped down. */
  down: [number[], number[]];
  phase: "pick" | "play" | "over";
  firstSeat: Seat;
  turn: Seat;
  /** A typed question waiting for the rival's answer. */
  pending: { by: Seat; text: string } | null;
  log: Asked[];
  guess: { by: Seat; face: number; right: boolean } | null;
  winner: Seat | null;
  moves: number;
}

const other = (s: Seat): Seat => (s === 0 ? 1 : 0);
const seatOf = (state: WhoState, by: PlayerId): Seat | -1 => (by === state.players[0] ? 0 : by === state.players[1] ? 1 : -1);
const isFace = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < FACES.length;
/** Tidy a typed question: one line, no control characters, not too long. */
export const cleanQuestion = (text: string) => text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_QUESTION);

/** Pandas `seat` still has standing (not flipped down). */
export const standing = (state: WhoState, seat: Seat) => state.order.filter((f) => !state.down[seat].includes(f));

function shuffled(): number[] {
  const a = FACES.map((f) => f.id);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const whoEngine: GameEngine<WhoState, WhoMove> = {
  setup(players: Player[], options?: SetupOptions): WhoState {
    const first = ((options?.firstSeat ?? 0) % 2) as Seat;
    return {
      players: [players[0].id, players[1].id],
      variant: options?.variant === "chat" ? "chat" : "list",
      order: shuffled(),
      secret: [null, null],
      down: [[], []],
      phase: "pick",
      firstSeat: first,
      turn: first,
      pending: null,
      log: [],
      guess: null,
      winner: null,
      moves: 0,
    };
  },

  /** Picking: the first player still to pick; then whoever must act (the answerer, while a question waits). */
  currentPlayer(state) {
    if (state.phase === "over") return null;
    if (state.phase === "pick") {
      const seat = [state.firstSeat, other(state.firstSeat)].find((s) => state.secret[s] === null);
      return seat === undefined ? null : state.players[seat];
    }
    return state.players[state.pending ? other(state.pending.by) : state.turn];
  },

  canAct(state, by) {
    const seat = seatOf(state, by);
    if (seat === -1 || state.phase === "over") return false;
    if (state.phase === "pick") return state.secret[seat] === null;
    return state.pending ? seat === other(state.pending.by) : seat === state.turn;
  },

  isValidMove(state, move, by) {
    if (!move || typeof move !== "object" || !whoEngine.canAct!(state, by)) return false;
    const seat = seatOf(state, by) as Seat;
    const m = move as unknown as Record<string, unknown>;
    if (state.phase === "pick") return m.type === "pick" && isFace(m.face);
    if (state.pending) return m.type === "answer" && typeof m.yes === "boolean";
    switch (m.type) {
      case "ask":
        if (state.variant === "list") return typeof m.q === "string" && questionById(m.q) !== null && !state.log.some((a) => a.by === seat && a.q === m.q);
        return typeof m.text === "string" && cleanQuestion(m.text).length >= 3;
      case "flip":
        return isFace(m.face);
      case "guess":
        return isFace(m.face) && !state.down[seat].includes(m.face);
      default:
        return false;
    }
  },

  applyMove(state, move, by) {
    if (!whoEngine.isValidMove(state, move, by)) return state;
    const seat = seatOf(state, by) as Seat;
    const moves = state.moves + 1;
    switch (move.type) {
      case "pick": {
        const secret: WhoState["secret"] = [state.secret[0], state.secret[1]];
        secret[seat] = move.face;
        return { ...state, secret, phase: secret[0] !== null && secret[1] !== null ? "play" : "pick", moves };
      }
      case "ask": {
        if ("text" in move) return { ...state, pending: { by: seat, text: cleanQuestion(move.text) }, moves };
        const q = questionById(move.q)!;
        const rival = state.secret[other(seat)];
        // The server always knows; on a device that can't (a hidden view), nothing changes.
        if (rival === null || rival < 0) return state;
        const yes = q.test(FACES[rival]);
        const down: WhoState["down"] = [state.down[0], state.down[1]];
        down[seat] = [...new Set([...state.down[seat], ...state.order.filter((f) => q.test(FACES[f]) !== yes)])];
        return { ...state, down, log: [...state.log, { by: seat, q: q.id, text: q.text, yes }], turn: other(seat), moves };
      }
      case "answer": {
        const asked = state.pending!;
        return { ...state, pending: null, log: [...state.log, { by: asked.by, text: asked.text, yes: move.yes }], turn: other(asked.by), moves };
      }
      case "flip": {
        const down: WhoState["down"] = [state.down[0], state.down[1]];
        down[seat] = state.down[seat].includes(move.face) ? state.down[seat].filter((f) => f !== move.face) : [...state.down[seat], move.face];
        return { ...state, down, moves };
      }
      case "guess": {
        const right = state.secret[other(seat)] === move.face;
        return { ...state, phase: "over", guess: { by: seat, face: move.face, right }, winner: right ? seat : other(seat), moves };
      }
    }
  },

  getResult(state): GameResult {
    return state.winner === null ? { status: "playing" } : { status: "win", winners: [state.players[state.winner]] };
  },

  /** Each player sees only their own panda until the game is over. */
  viewFor(state, by) {
    if (state.phase === "over") return state;
    const seat = by === null ? -1 : seatOf(state, by);
    // Keep "has picked" visible as -1, without saying which panda.
    const hide = (s: Seat) => (s === seat || state.secret[s] === null ? state.secret[s] : -1);
    return { ...state, secret: [hide(0), hide(1)] };
  },
};

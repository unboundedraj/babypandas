/**
 * Snakes & Ladders rules: plain TypeScript, no React or browser code, so the
 * room server runs the same engine (and rolls the dice) as referee.
 *
 * - 2–4 players start off the board and take turns rolling one die.
 * - Land at the foot of a ladder to climb it; land on a snake's head to slide
 *   down to its tail.
 * - A 6 rolls again (a third 6 in a row still moves, but the turn passes).
 * - Land exactly on 100 to win; a roll that would go past it doesn't move.
 * The die comes from a seed in the state; `viewFor` hides the seed.
 */
import type { GameEngine, GameResult, Player, PlayerId, SetupOptions } from "../types";

export const LAST = 100;
/** Foot → top. */
export const LADDERS: Record<number, number> = { 4: 25, 13: 46, 33: 49, 42: 63, 50: 69, 62: 81, 74: 92 };
/** Head → tail. */
export const SNAKES: Record<number, number> = { 27: 5, 40: 3, 43: 18, 54: 31, 66: 45, 76: 58, 89: 53, 95: 77, 99: 41 };

export interface SnlMove {
  type: "roll";
}

export interface SnlEvent {
  by: number;
  die: number;
  from: number;
  /** Where the roll took the token, before any ladder or snake. */
  landed: number;
  to: number;
  via: "ladder" | "snake" | null;
  /** The roll went past 100, so the token stayed. */
  over: boolean;
  again: boolean;
}

export interface SnlState {
  players: PlayerId[];
  /** 0 = not on the board yet, 1–100 = square. */
  at: number[];
  turn: number;
  sixes: number;
  last: SnlEvent | null;
  winner: number | null;
  seed: number;
  moves: number;
}

function rand(seed: number): [number, number] {
  const next = (seed + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

export const snlEngine: GameEngine<SnlState, SnlMove> = {
  setup(players: Player[], options?: SetupOptions): SnlState {
    return {
      players: players.map((p) => p.id),
      at: players.map(() => 0),
      turn: (options?.firstSeat ?? 0) % players.length,
      sixes: 0,
      last: null,
      winner: null,
      seed: Math.floor(Math.random() * 2 ** 32) >>> 0,
      moves: 0,
    };
  },

  currentPlayer: (state) => (state.winner === null ? state.players[state.turn] : null),

  isValidMove: (state, move, by) => state.winner === null && by === state.players[state.turn] && Boolean(move) && typeof move === "object" && move.type === "roll",

  applyMove(state, move, by) {
    if (!snlEngine.isValidMove(state, move, by)) return state;
    const seat = state.turn;
    const [x, seed] = rand(state.seed);
    const die = 1 + Math.floor(x * 6);
    const from = state.at[seat];
    const over = from + die > LAST;
    const landed = over ? from : from + die;
    const to = LADDERS[landed] ?? SNAKES[landed] ?? landed;
    const via = LADDERS[landed] ? "ladder" : SNAKES[landed] ? "snake" : null;
    const at = state.at.slice();
    at[seat] = to;
    const won = to === LAST;
    const sixes = die === 6 ? state.sixes + 1 : 0;
    const again = !won && die === 6 && sixes < 3;
    return {
      ...state,
      at,
      seed,
      sixes: again ? sixes : 0,
      turn: won || again ? seat : (seat + 1) % state.players.length,
      winner: won ? seat : null,
      last: { by: seat, die, from, landed, to, via, over, again },
      moves: state.moves + 1,
    };
  },

  getResult: (state): GameResult => (state.winner === null ? { status: "playing" } : { status: "win", winners: [state.players[state.winner]] }),

  /** The die's seed stays on the server. */
  viewFor: (state) => ({ ...state, seed: 0 }),
};

/** Nothing to decide: the bot just rolls. */
export const snlBot = (): SnlMove => ({ type: "roll" });

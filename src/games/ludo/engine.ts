/**
 * Ludo rules: plain TypeScript, no React or browser code, so the room server
 * runs the same engine (and rolls the dice) as referee.
 *
 * - 2–4 players, four tokens each, starting at home (the base).
 * - Roll the die, then move one token. A 6 is needed to bring a token out.
 * - A 6, knocking a rival out, or getting a token home earns another roll;
 *   three 6s in a row lose the turn.
 * - Landing on a rival's token sends it home, except on the star and start
 *   squares, which are safe.
 * - Tokens go once round the 52-square track, then up their own column; the
 *   centre needs the exact roll. First with all four tokens home wins.
 * The die comes from a seed in the state; `viewFor` hides the seed.
 */
import type { GameEngine, GameResult, Player, PlayerId, SetupOptions } from "../types";

export const TRACK = 52;
/** Steps from a token's start square to the centre (its last track square is 50, then 51–55 up the column). */
export const HOME = 56;
export const TOKENS = 4;
/** Safe squares, as track positions: each colour's start and the four stars. */
export const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];

export interface LudoMove {
  type: "roll" | "move";
  token?: number;
}

export type LudoEvent =
  | { kind: "roll"; by: number; die: number; stuck: boolean; threeSixes: boolean }
  | { kind: "move"; by: number; token: number; from: number; to: number; captured: { seat: number; token: number }[]; home: boolean };

export interface LudoState {
  players: PlayerId[];
  /** Which corner of the board each seat plays from (0–3): opposite corners for two. */
  corner: number[];
  /** Progress of each token: -1 at home base, 0–50 on the track, 51–55 up the column, 56 finished. */
  tokens: number[][];
  turn: number;
  phase: "roll" | "move" | "over";
  die: number | null;
  sixes: number;
  last: LudoEvent | null;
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

/** The track square (0–51) a token on the track stands on, or -1 off the track. */
export function squareOf(state: LudoState, seat: number, progress: number) {
  if (progress < 0 || progress > 50) return -1;
  return (state.corner[seat] * 13 + progress) % TRACK;
}

/** Where a token would end up with this roll, or null if it can't move. */
export function target(progress: number, die: number): number | null {
  if (progress === HOME) return null;
  if (progress < 0) return die === 6 ? 0 : null;
  const to = progress + die;
  return to > HOME ? null : to;
}

export const movable = (state: LudoState, seat: number, die: number) => state.tokens[seat].map((p, i) => (target(p, die) === null ? -1 : i)).filter((i) => i >= 0);
export const homeCount = (state: LudoState, seat: number) => state.tokens[seat].filter((p) => p === HOME).length;

function nextSeat(state: LudoState) {
  return (state.turn + 1) % state.players.length;
}

export const ludoEngine: GameEngine<LudoState, LudoMove> = {
  setup(players: Player[], options?: SetupOptions): LudoState {
    const n = players.length;
    const corner = n === 2 ? [0, 2] : n === 3 ? [0, 1, 2] : [0, 1, 2, 3];
    return {
      players: players.map((p) => p.id),
      corner,
      tokens: players.map(() => Array<number>(TOKENS).fill(-1)),
      turn: (options?.firstSeat ?? 0) % n,
      phase: "roll",
      die: null,
      sixes: 0,
      last: null,
      winner: null,
      seed: Math.floor(Math.random() * 2 ** 32) >>> 0,
      moves: 0,
    };
  },

  currentPlayer: (state) => (state.phase === "over" ? null : state.players[state.turn]),

  isValidMove(state, move, by) {
    if (state.phase === "over" || by !== state.players[state.turn] || !move || typeof move !== "object") return false;
    if (state.phase === "roll") return move.type === "roll";
    return move.type === "move" && Number.isInteger(move.token) && movable(state, state.turn, state.die!).includes(move.token!);
  },

  applyMove(state, move, by) {
    if (!ludoEngine.isValidMove(state, move, by)) return state;
    const seat = state.turn;
    const moves = state.moves + 1;
    if (move.type === "roll") {
      const [x, seed] = rand(state.seed);
      const die = 1 + Math.floor(x * 6);
      const sixes = die === 6 ? state.sixes + 1 : 0;
      if (sixes === 3) {
        // Three 6s in a row: the turn is lost.
        return { ...state, seed, die, sixes: 0, turn: nextSeat(state), phase: "roll", moves, last: { kind: "roll", by: seat, die, stuck: true, threeSixes: true } };
      }
      const can = movable(state, seat, die);
      if (!can.length) {
        // Nothing can move: a 6 still rolls again, anything else passes.
        return { ...state, seed, die, sixes: die === 6 ? sixes : 0, turn: die === 6 ? seat : nextSeat(state), phase: "roll", moves, last: { kind: "roll", by: seat, die, stuck: true, threeSixes: false } };
      }
      return { ...state, seed, die, sixes, phase: "move", moves, last: { kind: "roll", by: seat, die, stuck: false, threeSixes: false } };
    }

    const token = move.token!;
    const from = state.tokens[seat][token];
    const to = target(from, state.die!)!;
    const tokens = state.tokens.map((t) => t.slice());
    tokens[seat][token] = to;
    const captured: { seat: number; token: number }[] = [];
    const square = squareOf(state, seat, to);
    if (square >= 0 && !SAFE.includes(square)) {
      tokens.forEach((list, s) => {
        if (s === seat) return;
        list.forEach((p, i) => {
          if (squareOf(state, s, p) === square) {
            list[i] = -1;
            captured.push({ seat: s, token: i });
          }
        });
      });
    }
    const home = to === HOME;
    const won = tokens[seat].every((p) => p === HOME);
    const again = !won && (state.die === 6 || captured.length > 0 || home);
    const last: LudoEvent = { kind: "move", by: seat, token, from, to, captured, home };
    if (won) return { ...state, tokens, phase: "over", winner: seat, moves, last };
    return { ...state, tokens, phase: "roll", turn: again ? seat : nextSeat(state), sixes: again ? state.sixes : 0, moves, last };
  },

  getResult(state): GameResult {
    return state.winner === null ? { status: "playing" } : { status: "win", winners: [state.players[state.winner]] };
  },

  /** The die's seed stays on the server. */
  viewFor: (state) => ({ ...state, seed: 0 }),
};

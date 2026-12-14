/**
 * Computer player. Easy plays mostly at random (leaning to the centre).
 * Medium takes wins, usually blocks, and otherwise mixes a short look-ahead
 * with random moves. Hard searches 7 moves ahead with alpha-beta pruning.
 */
import type { BotLevel, PlayerId } from "../types";
import { COLS, ROWS, dropRow, fourInARowEngine, indexOf, winsAt, type Cell, type FourInARowMove, type FourInARowState, type Seat } from "./engine";

type Random = () => number;

const ORDER = [3, 2, 4, 1, 5, 0, 6];
const WIN = 1_000_000;

const pick = <T,>(items: T[], random: Random): T => items[Math.min(items.length - 1, Math.floor(random() * items.length))];
const other = (s: Seat): Seat => (s === 0 ? 1 : 0);

function legal(board: Cell[]) {
  return ORDER.filter((c) => dropRow(board, c) >= 0);
}

/** Column where `seat` would win right now, if any. */
function winningColumn(board: Cell[], seat: Seat): number | null {
  for (const c of legal(board)) {
    const i = indexOf(dropRow(board, c), c);
    board[i] = seat;
    const wins = winsAt(board, i);
    board[i] = null;
    if (wins) return c;
  }
  return null;
}

/** All 69 windows of four cells (rows, columns, both diagonals), computed once. */
const WINDOWS: number[][] = (() => {
  const list: number[][] = [];
  const dirs: [number, number][] = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      for (const [dr, dc] of dirs) {
        const er = r + dr * 3;
        const ec = c + dc * 3;
        if (er >= 0 && er < ROWS && ec >= 0 && ec < COLS) list.push([0, 1, 2, 3].map((k) => indexOf(r + dr * k, c + dc * k)));
      }
  return list;
})();
const CENTRE = Array.from({ length: ROWS }, (_, r) => indexOf(r, 3));

/** Heuristic value of a position for `me` (positive is good for me): windows of four, centre control. */
function evaluate(board: Cell[], me: Seat): number {
  let score = 0;
  for (const i of CENTRE) {
    const v = board[i];
    if (v === me) score += 3;
    else if (v !== null) score -= 3;
  }
  for (const w of WINDOWS) {
    let mine = 0;
    let theirs = 0;
    for (let k = 0; k < 4; k++) {
      const v = board[w[k]];
      if (v === me) mine++;
      else if (v !== null) theirs++;
    }
    if (mine && theirs) continue;
    if (mine === 3) score += 6;
    else if (mine === 2) score += 2;
    else if (theirs === 3) score -= 8;
    else if (theirs === 2) score -= 2;
  }
  return score;
}

/** Negamax with alpha-beta: value of the position for `toMove`. */
function negamax(board: Cell[], depth: number, alpha: number, beta: number, toMove: Seat, plies: number): number {
  const moves = legal(board);
  if (moves.length === 0) return 0;
  if (depth === 0) return evaluate(board, toMove);
  let best = -Infinity;
  for (const c of moves) {
    const i = indexOf(dropRow(board, c), c);
    board[i] = toMove;
    const value = winsAt(board, i) ? WIN - plies : -negamax(board, depth - 1, -beta, -alpha, other(toMove), plies + 1);
    board[i] = null;
    if (value > best) best = value;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/** Best columns for the player to move, searching `depth` plies. */
export function bestColumns(state: FourInARowState, depth: number): number[] {
  const board = state.board.slice();
  const me = state.turn;
  let best = -Infinity;
  let columns: number[] = [];
  for (const c of legal(board)) {
    const i = indexOf(dropRow(board, c), c);
    board[i] = me;
    const value = winsAt(board, i) ? WIN : -negamax(board, depth - 1, -Infinity, Infinity, other(me), 1);
    board[i] = null;
    if (value > best) {
      best = value;
      columns = [c];
    } else if (value === best) columns.push(c);
  }
  return columns;
}

export function fourInARowBot(state: FourInARowState, me: PlayerId, level: BotLevel, random: Random = Math.random): FourInARowMove {
  const moves = fourInARowEngine.getValidMoves!(state, me);
  if (moves.length === 0) throw new Error("Bot has no move");
  const seat = state.turn;
  const board = state.board.slice();

  if (level === "easy") {
    // Mostly random, with the centre columns a bit more likely.
    const weighted = moves.flatMap((c) => Array(4 - Math.abs(3 - c)).fill(c) as number[]);
    return pick(weighted, random);
  }

  const win = winningColumn(board, seat);
  if (win !== null) return win;

  if (level === "medium") {
    const block = winningColumn(board, other(seat));
    if (block !== null && random() < 0.8) return block;
    return random() < 0.55 ? pick(bestColumns(state, 3), random) : pick(moves, random);
  }

  return pick(bestColumns(state, 7), random);
}

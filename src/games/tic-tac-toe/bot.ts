/**
 * Computer player. Easy plays randomly, Medium plays the best move half the
 * time, Hard plays perfectly (minimax): it never loses.
 */
import type { BotLevel, PlayerId } from "../types";
import { ticTacToeEngine, winningLine, type Cell, type Seat, type TicTacToeMove, type TicTacToeState } from "./engine";

type Random = () => number;

const pick = <T,>(items: T[], random: Random): T => items[Math.min(items.length - 1, Math.floor(random() * items.length))];

const memo = new Map<string, number>();

/** One step further away counts for less: quicker wins and slower losses score better. */
const discount = (v: number) => v - Math.sign(v);

/** Value of a position for `me`, with `toMove` to play: +10 win … 0 draw … −10 loss. */
function value(board: Cell[], toMove: Seat, me: Seat): number {
  const key = board.map((c) => (c === null ? "." : c)).join("") + toMove + me;
  const cached = memo.get(key);
  if (cached !== undefined) return cached;
  const win = winningLine(board);
  let result: number;
  if (win) result = win.seat === me ? 10 : -10;
  else if (board.every((c) => c !== null)) result = 0;
  else {
    result = toMove === me ? -Infinity : Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] !== null) continue;
      board[i] = toMove;
      const v = discount(value(board, toMove === 0 ? 1 : 0, me));
      board[i] = null;
      result = toMove === me ? Math.max(result, v) : Math.min(result, v);
    }
  }
  memo.set(key, result);
  return result;
}

/** All moves tied for the best minimax score. */
export function bestMoves(state: TicTacToeState): TicTacToeMove[] {
  const me = state.turn;
  const board = state.board.slice();
  let best = -Infinity;
  let moves: number[] = [];
  for (let i = 0; i < 9; i++) {
    if (board[i] !== null) continue;
    board[i] = me;
    const score = value(board, me === 0 ? 1 : 0, me);
    board[i] = null;
    if (score > best) {
      best = score;
      moves = [i];
    } else if (score === best) moves.push(i);
  }
  return moves;
}

export function ticTacToeBot(state: TicTacToeState, me: PlayerId, level: BotLevel, random: Random = Math.random): TicTacToeMove {
  const moves = ticTacToeEngine.getValidMoves!(state, me);
  if (moves.length === 0) throw new Error("Bot has no move");
  const useBest = level === "hard" || (level === "medium" && random() < 0.5);
  return pick(useBest ? bestMoves(state) : moves, random);
}

/**
 * Tic-Tac-Toe rules. Plain TypeScript: no React, no browser APIs, no side
 * effects, never mutates a state (so it can also run on the room server).
 */
import type { GameEngine, GameResult, Player, PlayerId, SetupOptions } from "../types";

export type Seat = 0 | 1;
export type Cell = Seat | null;

export interface TicTacToeState {
  /** 9 cells, row by row; the seat that marked each cell (0 = X, 1 = O). */
  board: Cell[];
  players: [PlayerId, PlayerId];
  /** Seat to move next. */
  turn: Seat;
  /** Seat that moved first this game. */
  firstSeat: Seat;
  moves: number;
}

/** A move is the index (0–8) of an empty cell. */
export type TicTacToeMove = number;

export const LINES: readonly (readonly [number, number, number])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

/** The completed line and its owner, if any. */
export function winningLine(board: readonly Cell[]): { seat: Seat; line: readonly [number, number, number] } | null {
  for (const line of LINES) {
    const [a, b, c] = line;
    const seat = board[a];
    if (seat !== null && seat === board[b] && seat === board[c]) return { seat, line };
  }
  return null;
}

export const isBoardFull = (board: readonly Cell[]) => board.every((c) => c !== null);

/** X is always the seat that moved first. */
export const markOf = (state: Pick<TicTacToeState, "firstSeat">, seat: Seat): "X" | "O" => (seat === state.firstSeat ? "X" : "O");

export const ticTacToeEngine: GameEngine<TicTacToeState, TicTacToeMove> = {
  setup(players: Player[], options?: SetupOptions): TicTacToeState {
    if (players.length !== 2) throw new Error("Tic-Tac-Toe needs exactly 2 players");
    const firstSeat: Seat = options?.firstSeat === 1 ? 1 : 0;
    return {
      board: Array<Cell>(9).fill(null),
      players: [players[0].id, players[1].id],
      turn: firstSeat,
      firstSeat,
      moves: 0,
    };
  },

  currentPlayer(state) {
    return this.getResult(state).status === "playing" ? state.players[state.turn] : null;
  },

  isValidMove(state, move, by) {
    return (
      Number.isInteger(move) &&
      move >= 0 &&
      move < 9 &&
      state.board[move] === null &&
      by === state.players[state.turn] &&
      this.getResult(state).status === "playing"
    );
  },

  applyMove(state, move, by) {
    if (!this.isValidMove(state, move, by)) throw new Error(`Invalid move ${move} by ${by}`);
    const board = state.board.slice();
    board[move] = state.turn;
    return { ...state, board, turn: state.turn === 0 ? 1 : 0, moves: state.moves + 1 };
  },

  getResult(state): GameResult {
    const win = winningLine(state.board);
    if (win) return { status: "win", winners: [state.players[win.seat]] };
    if (isBoardFull(state.board)) return { status: "draw" };
    return { status: "playing" };
  },

  getValidMoves(state, by) {
    if (by !== state.players[state.turn] || this.getResult(state).status !== "playing") return [];
    return state.board.flatMap((cell, i) => (cell === null ? [i] : []));
  },
};

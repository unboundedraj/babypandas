/**
 * Four-in-a-Row rules. Plain TypeScript: no React, no browser APIs, never
 * mutates a state. Board: 7 columns × 6 rows, index = row * 7 + col, row 0 at
 * the top. A move is a column; the disc falls to the lowest free row.
 */
import type { GameEngine, GameResult, Player, PlayerId, SetupOptions } from "../types";

export const COLS = 7;
export const ROWS = 6;
export type Seat = 0 | 1;
export type Cell = Seat | null;

export interface FourInARowState {
  board: Cell[];
  players: [PlayerId, PlayerId];
  turn: Seat;
  firstSeat: Seat;
  moves: number;
  /** Cell index of the most recent disc, for the drop animation. */
  lastCell: number | null;
}

/** A move is a column, 0–6. */
export type FourInARowMove = number;

const DIRECTIONS: readonly [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

export const indexOf = (row: number, col: number) => row * COLS + col;

/** Lowest empty row in a column, or -1 if the column is full. */
export function dropRow(board: readonly Cell[], col: number): number {
  for (let row = ROWS - 1; row >= 0; row--) if (board[indexOf(row, col)] === null) return row;
  return -1;
}

/** True if the disc at `index` is part of four in a row. */
export function winsAt(board: readonly Cell[], index: number): boolean {
  const seat = board[index];
  if (seat === null) return false;
  const row = Math.floor(index / COLS);
  const col = index % COLS;
  for (const [dr, dc] of DIRECTIONS) {
    let count = 1;
    for (const sign of [1, -1]) {
      let r = row + dr * sign;
      let c = col + dc * sign;
      while (r >= 0 && r < ROWS && c >= 0 && c < COLS && board[indexOf(r, c)] === seat) {
        count++;
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (count >= 4) return true;
  }
  return false;
}

/** Every cell that belongs to a line of four or more, and its owner. */
export function winningCells(board: readonly Cell[]): { seat: Seat; cells: number[] } | null {
  const cells = new Set<number>();
  let owner: Seat | null = null;
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const seat = board[indexOf(row, col)];
      if (seat === null) continue;
      for (const [dr, dc] of DIRECTIONS) {
        const run = [0, 1, 2, 3].map((k) => [row + dr * k, col + dc * k] as const);
        if (run.every(([r, c]) => r >= 0 && r < ROWS && c >= 0 && c < COLS && board[indexOf(r, c)] === seat)) {
          owner ??= seat;
          for (const [r, c] of run) cells.add(indexOf(r, c));
        }
      }
    }
  }
  return owner === null ? null : { seat: owner, cells: [...cells].sort((a, b) => a - b) };
}

export const isBoardFull = (board: readonly Cell[]) => board.every((c) => c !== null);

export const fourInARowEngine: GameEngine<FourInARowState, FourInARowMove> = {
  setup(players: Player[], options?: SetupOptions): FourInARowState {
    if (players.length !== 2) throw new Error("Four-in-a-Row needs exactly 2 players");
    const firstSeat: Seat = options?.firstSeat === 1 ? 1 : 0;
    return {
      board: Array<Cell>(COLS * ROWS).fill(null),
      players: [players[0].id, players[1].id],
      turn: firstSeat,
      firstSeat,
      moves: 0,
      lastCell: null,
    };
  },

  currentPlayer(state) {
    return this.getResult(state).status === "playing" ? state.players[state.turn] : null;
  },

  isValidMove(state, move, by) {
    return (
      Number.isInteger(move) &&
      move >= 0 &&
      move < COLS &&
      dropRow(state.board, move) >= 0 &&
      by === state.players[state.turn] &&
      this.getResult(state).status === "playing"
    );
  },

  applyMove(state, move, by) {
    if (!this.isValidMove(state, move, by)) throw new Error(`Invalid move ${move} by ${by}`);
    const board = state.board.slice();
    const cell = indexOf(dropRow(board, move), move);
    board[cell] = state.turn;
    return { ...state, board, turn: state.turn === 0 ? 1 : 0, moves: state.moves + 1, lastCell: cell };
  },

  getResult(state): GameResult {
    // Only the last disc can have made a new line, but check fully for safety when lastCell is unknown.
    const win = state.lastCell !== null ? (winsAt(state.board, state.lastCell) ? { seat: state.board[state.lastCell] as Seat } : null) : winningCells(state.board);
    if (win) return { status: "win", winners: [state.players[win.seat]] };
    if (isBoardFull(state.board)) return { status: "draw" };
    return { status: "playing" };
  },

  getValidMoves(state, by) {
    if (by !== state.players[state.turn] || this.getResult(state).status !== "playing") return [];
    return Array.from({ length: COLS }, (_, c) => c).filter((c) => dropRow(state.board, c) >= 0);
  },
};

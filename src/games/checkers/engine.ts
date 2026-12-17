/**
 * Checkers (American / English draughts) rules. Plain TypeScript: no React,
 * no browser APIs, never mutates a state.
 *
 * 8×8 board, index = row * 8 + col, row 0 at the top; pieces stand on dark
 * squares ((row + col) odd). Seat 0 starts at the bottom and moves up; seat 1
 * starts at the top and moves down. Men move one square diagonally forward;
 * kings also move backward. Captures are compulsory, and a capturing piece
 * keeps jumping while it can (a man that reaches the far row is crowned and
 * its move ends). A player with no legal move loses. 40 moves each without a
 * capture or a man moving is a draw.
 */
import type {
  GameEngine,
  GameResult,
  Player,
  PlayerId,
  SetupOptions,
} from "../types";

export const SIZE = 8;
export type Seat = 0 | 1;

export interface Piece {
  /** Stable id, so the board can slide a piece from square to square. */
  id: number;
  seat: Seat;
  king: boolean;
}

/** A move is the squares the piece visits: from, then each landing square. */
export interface CheckersMove {
  path: number[];
}

export interface LastMove {
  by: Seat;
  path: number[];
  captured: number[];
  crowned: boolean;
}

export interface CheckersState {
  board: (Piece | null)[];
  players: [PlayerId, PlayerId];
  turn: Seat;
  firstSeat: Seat;
  moves: number;
  /** Plies since the last capture or man move (80 = a draw). */
  quiet: number;
  last: LastMove | null;
}

export const DRAW_PLIES = 80;

export const rowOf = (i: number) => Math.floor(i / SIZE);
export const colOf = (i: number) => i % SIZE;
export const at = (row: number, col: number) => row * SIZE + col;
export const isDark = (i: number) => (rowOf(i) + colOf(i)) % 2 === 1;

/* ---------------- fast board for move generation ---------------- */

/**
 * Numbers instead of objects: 0 empty, 1 man and 2 king of seat 0,
 * -1 man and -2 king of seat 1.
 */
export type Grid = Int8Array;

export function toGrid(board: readonly (Piece | null)[]): Grid {
  const g = new Int8Array(SIZE * SIZE);
  board.forEach((p, i) => {
    if (p) g[i] = (p.king ? 2 : 1) * (p.seat === 0 ? 1 : -1);
  });
  return g;
}

export interface GenMove {
  path: number[];
  captured: number[];
}

const DIRS: readonly [number, number][] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
const own = (v: number, seat: Seat) => (seat === 0 ? v > 0 : v < 0);
const kingRow = (seat: Seat) => (seat === 0 ? 0 : SIZE - 1);
const forward = (seat: Seat) => (seat === 0 ? -1 : 1);

function dirsFor(v: number, seat: Seat) {
  return Math.abs(v) === 2 ? DIRS : DIRS.filter(([dr]) => dr === forward(seat));
}

/** Every jump sequence from `from` (each ends when no further jump is possible or the man is crowned). */
function jumpsFrom(g: Grid, from: number, seat: Seat): GenMove[] {
  const v = g[from];
  const out: GenMove[] = [];
  const dead = new Set<number>();
  const walk = (sq: number, path: number[], captured: number[]) => {
    let extended = false;
    const r = rowOf(sq);
    const c = colOf(sq);
    for (const [dr, dc] of dirsFor(v, seat)) {
      const mr = r + dr;
      const mc = c + dc;
      const lr = r + dr * 2;
      const lc = c + dc * 2;
      if (lr < 0 || lr >= SIZE || lc < 0 || lc >= SIZE) continue;
      const mid = at(mr, mc);
      const land = at(lr, lc);
      const m = g[mid];
      if (m === 0 || own(m, seat) || dead.has(mid)) continue;
      if (g[land] !== 0 && land !== from) continue;
      extended = true;
      const crowned = Math.abs(v) === 1 && lr === kingRow(seat);
      dead.add(mid);
      if (crowned)
        out.push({ path: [...path, land], captured: [...captured, mid] });
      else walk(land, [...path, land], [...captured, mid]);
      dead.delete(mid);
    }
    if (!extended && captured.length > 0) out.push({ path, captured });
  };
  walk(from, [from], []);
  return out;
}

/** All legal moves for `seat`: captures if there are any, otherwise simple moves. */
export function legalMoves(g: Grid, seat: Seat): GenMove[] {
  const jumps: GenMove[] = [];
  for (let i = 0; i < SIZE * SIZE; i++)
    if (g[i] !== 0 && own(g[i], seat)) jumps.push(...jumpsFrom(g, i, seat));
  if (jumps.length) return jumps;
  const steps: GenMove[] = [];
  for (let i = 0; i < SIZE * SIZE; i++) {
    const v = g[i];
    if (v === 0 || !own(v, seat)) continue;
    for (const [dr, dc] of dirsFor(v, seat)) {
      const r = rowOf(i) + dr;
      const c = colOf(i) + dc;
      if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) continue;
      if (g[at(r, c)] === 0) steps.push({ path: [i, at(r, c)], captured: [] });
    }
  }
  return steps;
}

/** Play a generated move on a grid (returns a new grid). */
export function playGrid(g: Grid, m: GenMove, seat: Seat): Grid {
  const n = g.slice();
  const from = m.path[0];
  const to = m.path[m.path.length - 1];
  let v = n[from];
  n[from] = 0;
  for (const c of m.captured) n[c] = 0;
  if (Math.abs(v) === 1 && rowOf(to) === kingRow(seat)) v = v * 2;
  n[to] = v;
  return n;
}

const samePath = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/* ---------------- the engine ---------------- */

export const checkersEngine: GameEngine<CheckersState, CheckersMove> = {
  setup(players: Player[], options?: SetupOptions): CheckersState {
    if (players.length !== 2)
      throw new Error("Checkers needs exactly 2 players");
    const firstSeat: Seat = options?.firstSeat === 1 ? 1 : 0;
    const board: (Piece | null)[] = Array(SIZE * SIZE).fill(null);
    let id = 1;
    for (let i = 0; i < SIZE * SIZE; i++) {
      if (!isDark(i)) continue;
      if (rowOf(i) <= 2) board[i] = { id: id++, seat: 1, king: false };
      else if (rowOf(i) >= 5) board[i] = { id: id++, seat: 0, king: false };
    }
    return {
      board,
      players: [players[0].id, players[1].id],
      turn: firstSeat,
      firstSeat,
      moves: 0,
      quiet: 0,
      last: null,
    };
  },

  currentPlayer(state) {
    return this.getResult(state).status === "playing"
      ? state.players[state.turn]
      : null;
  },

  isValidMove(state, move, by) {
    if (
      !move ||
      !Array.isArray(move.path) ||
      move.path.length < 2 ||
      move.path.length > 12
    )
      return false;
    if (
      !move.path.every((i) => Number.isInteger(i) && i >= 0 && i < SIZE * SIZE)
    )
      return false;
    if (
      by !== state.players[state.turn] ||
      this.getResult(state).status !== "playing"
    )
      return false;
    return legalMoves(toGrid(state.board), state.turn).some((m) =>
      samePath(m.path, move.path),
    );
  },

  applyMove(state, move, by) {
    if (!this.isValidMove(state, move, by))
      throw new Error(`Invalid move ${JSON.stringify(move)} by ${by}`);
    const gen = legalMoves(toGrid(state.board), state.turn).find((m) =>
      samePath(m.path, move.path),
    )!;
    const board = state.board.slice();
    const from = gen.path[0];
    const to = gen.path[gen.path.length - 1];
    const piece = board[from]!;
    board[from] = null;
    for (const c of gen.captured) board[c] = null;
    const crowned = !piece.king && rowOf(to) === kingRow(state.turn);
    board[to] = crowned ? { ...piece, king: true } : piece;
    const quiet = gen.captured.length > 0 || !piece.king ? 0 : state.quiet + 1;
    return {
      ...state,
      board,
      turn: state.turn === 0 ? 1 : 0,
      moves: state.moves + 1,
      quiet,
      last: { by: state.turn, path: gen.path, captured: gen.captured, crowned },
    };
  },

  getResult(state): GameResult {
    if (state.quiet >= DRAW_PLIES) return { status: "draw" };
    if (legalMoves(toGrid(state.board), state.turn).length === 0)
      return {
        status: "win",
        winners: [state.players[state.turn === 0 ? 1 : 0]],
      };
    return { status: "playing" };
  },

  getValidMoves(state, by) {
    if (
      by !== state.players[state.turn] ||
      this.getResult(state).status !== "playing"
    )
      return [];
    return legalMoves(toGrid(state.board), state.turn).map((m) => ({
      path: m.path,
    }));
  },
};

/** Pieces and kings left for a seat. */
export function countPieces(state: CheckersState, seat: Seat) {
  let pieces = 0;
  let kings = 0;
  for (const p of state.board) {
    if (p?.seat !== seat) continue;
    pieces++;
    if (p.king) kings++;
  }
  return { pieces, kings };
}

/** True when the side to move must capture. */
export const mustCapture = (state: CheckersState) =>
  legalMoves(toGrid(state.board), state.turn).some(
    (m) => m.captured.length > 0,
  );

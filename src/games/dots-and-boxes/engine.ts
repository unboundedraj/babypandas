/**
 * Dots & Boxes rules. Plain TypeScript: no React, no browser APIs, never
 * mutates a state.
 *
 * The board has `rows × cols` boxes. Lines are numbered: first the horizontal
 * ones, h(r, c) = r * cols + c for r in 0..rows, then the vertical ones,
 * v(r, c) = H + r * (cols + 1) + c for c in 0..cols. A move is a line number.
 * Closing a box (its fourth side) scores it and gives the same player another turn.
 */
import type { GameEngine, GameResult, Player, PlayerId, SetupOptions } from "../types";

export interface DotsAndBoxesState {
  rows: number;
  cols: number;
  /** Seat that drew each line, or null. */
  lines: (number | null)[];
  /** Seat that owns each box (row-major), or null. */
  boxes: (number | null)[];
  players: PlayerId[];
  turn: number;
  firstSeat: number;
  moves: number;
  lastLine: number | null;
  /** Boxes closed by the last move (0, 1 or 2): if > 0, the same player goes again. */
  lastClosed: number;
}

export type DotsAndBoxesMove = number;

/** Boxes per side: a quick 4×4 for two players, 5×5 for three or four. */
export const sizeFor = (players: number) => (players <= 2 ? 4 : 5);

export const hCount = (s: Pick<DotsAndBoxesState, "rows" | "cols">) => (s.rows + 1) * s.cols;
export const lineCount = (s: Pick<DotsAndBoxesState, "rows" | "cols">) => hCount(s) + s.rows * (s.cols + 1);
export const hLine = (s: Pick<DotsAndBoxesState, "cols">, r: number, c: number) => r * s.cols + c;
export const vLine = (s: Pick<DotsAndBoxesState, "rows" | "cols">, r: number, c: number) => hCount(s) + r * (s.cols + 1) + c;

/** Where a line sits: orientation and its starting dot (row, col). */
export function lineAt(s: Pick<DotsAndBoxesState, "rows" | "cols">, line: number): { o: "h" | "v"; r: number; c: number } {
  const H = hCount(s);
  if (line < H) return { o: "h", r: Math.floor(line / s.cols), c: line % s.cols };
  const k = line - H;
  return { o: "v", r: Math.floor(k / (s.cols + 1)), c: k % (s.cols + 1) };
}

/** The four sides of box (r, c). */
export const boxSides = (s: Pick<DotsAndBoxesState, "rows" | "cols">, r: number, c: number) => [hLine(s, r, c), hLine(s, r + 1, c), vLine(s, r, c), vLine(s, r, c + 1)];

/** Boxes (as row-major indices) on either side of a line. */
export function boxesOf(s: Pick<DotsAndBoxesState, "rows" | "cols">, line: number): number[] {
  const { o, r, c } = lineAt(s, line);
  const out: number[] = [];
  if (o === "h") {
    if (r > 0) out.push((r - 1) * s.cols + c);
    if (r < s.rows) out.push(r * s.cols + c);
  } else {
    if (c > 0) out.push(r * s.cols + c - 1);
    if (c < s.cols) out.push(r * s.cols + c);
  }
  return out;
}

/** How many sides of a box are drawn. */
export function sidesDrawn(s: Pick<DotsAndBoxesState, "rows" | "cols" | "lines">, box: number): number {
  const r = Math.floor(box / s.cols);
  const c = box % s.cols;
  return boxSides(s, r, c).filter((l) => s.lines[l] !== null).length;
}

export function scores(s: Pick<DotsAndBoxesState, "boxes" | "players">): number[] {
  const out = s.players.map(() => 0);
  for (const owner of s.boxes) if (owner !== null) out[owner] += 1;
  return out;
}

export const dotsAndBoxesEngine: GameEngine<DotsAndBoxesState, DotsAndBoxesMove> = {
  setup(players: Player[], options?: SetupOptions): DotsAndBoxesState {
    if (players.length < 2 || players.length > 4) throw new Error("Dots & Boxes needs 2 to 4 players");
    const size = sizeFor(players.length);
    const firstSeat = Number.isInteger(options?.firstSeat) ? Math.abs(options!.firstSeat!) % players.length : 0;
    const base = { rows: size, cols: size };
    return {
      ...base,
      lines: Array(lineCount(base)).fill(null),
      boxes: Array(size * size).fill(null),
      players: players.map((p) => p.id),
      turn: firstSeat,
      firstSeat,
      moves: 0,
      lastLine: null,
      lastClosed: 0,
    };
  },

  currentPlayer(state) {
    return this.getResult(state).status === "playing" ? state.players[state.turn] : null;
  },

  isValidMove(state, move, by) {
    return (
      Number.isInteger(move) &&
      move >= 0 &&
      move < state.lines.length &&
      state.lines[move] === null &&
      by === state.players[state.turn] &&
      this.getResult(state).status === "playing"
    );
  },

  applyMove(state, move, by) {
    if (!this.isValidMove(state, move, by)) throw new Error(`Invalid move ${move} by ${by}`);
    const lines = state.lines.slice();
    lines[move] = state.turn;
    const boxes = state.boxes.slice();
    let closed = 0;
    for (const b of boxesOf(state, move)) {
      if (boxes[b] === null && sidesDrawn({ ...state, lines }, b) === 4) {
        boxes[b] = state.turn;
        closed++;
      }
    }
    return {
      ...state,
      lines,
      boxes,
      turn: closed > 0 ? state.turn : (state.turn + 1) % state.players.length,
      moves: state.moves + 1,
      lastLine: move,
      lastClosed: closed,
    };
  },

  getResult(state): GameResult {
    if (state.lines.some((l) => l === null)) return { status: "playing" };
    const s = scores(state);
    const best = Math.max(...s);
    const leaders = state.players.filter((_, i) => s[i] === best);
    if (leaders.length === state.players.length) return { status: "draw" };
    return { status: "win", winners: leaders };
  },

  getValidMoves(state, by) {
    if (by !== state.players[state.turn] || this.getResult(state).status !== "playing") return [];
    return state.lines.flatMap((l, i) => (l === null ? [i] : []));
  },
};

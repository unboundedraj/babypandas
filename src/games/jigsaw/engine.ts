/**
 * Jigsaw puzzle rules. Plain TypeScript: no React, no browser APIs, never
 * mutates a state, so a room server can run the same code for Together and
 * Race modes later.
 *
 * Coordinates are "board units": the picture is BOARD.w × BOARD.h (4:3). A
 * piece's position is the top-left corner of its cell (tabs stick out around
 * it). Loose pieces can sit anywhere in AREA, which surrounds the board.
 */
import type { PlayerId } from "../types";

export const PIECE_OPTIONS = [12, 35, 63, 108] as const;
export type PieceCount = (typeof PIECE_OPTIONS)[number];

export const GRID: Record<PieceCount, { rows: number; cols: number; label: string }> = {
  12: { rows: 3, cols: 4, label: "Easy" },
  35: { rows: 5, cols: 7, label: "Medium" },
  63: { rows: 7, cols: 9, label: "Hard" },
  108: { rows: 9, cols: 12, label: "Expert" },
};

export const BOARD = { w: 400, h: 300 } as const;
/** The play area: side margins and a tray below the board for loose pieces. */
export const AREA = { x0: -125, y0: -20, x1: 525, y1: 520 } as const;

export const isPieceCount = (n: unknown): n is PieceCount => PIECE_OPTIONS.includes(n as PieceCount);

/** Edge kinds: 1 = tab sticks out, -1 = blank cut in, 0 = flat border. */
export type Edge = -1 | 0 | 1;
export interface Edges {
  top: Edge;
  right: Edge;
  bottom: Edge;
  left: Edge;
}

export interface Point {
  x: number;
  y: number;
}

export interface JigsawState {
  pieces: PieceCount;
  rows: number;
  cols: number;
  seed: number;
  /** Current top-left of each piece's cell, in board units. */
  pos: Point[];
  /** Who placed each piece (it is then locked), or null while loose. */
  placedBy: (PlayerId | null)[];
  moves: number;
  startedAt: number | null;
  finishedAt: number | null;
}

/** Small seeded random number generator (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const cellSize = (s: Pick<JigsawState, "rows" | "cols">) => ({ w: BOARD.w / s.cols, h: BOARD.h / s.rows });
/** How far tabs reach beyond the cell. */
export const tabSize = (s: Pick<JigsawState, "rows" | "cols">) => {
  const { w, h } = cellSize(s);
  return 0.24 * Math.min(w, h);
};
export const homeOf = (s: Pick<JigsawState, "rows" | "cols">, i: number): Point => {
  const { w, h } = cellSize(s);
  return { x: (i % s.cols) * w, y: Math.floor(i / s.cols) * h };
};
/** A piece snaps in when dropped within this distance of home. */
export const snapDistance = (s: Pick<JigsawState, "rows" | "cols">) => {
  const { w, h } = cellSize(s);
  return 0.32 * Math.min(w, h);
};

/** Seeded tabs and blanks; neighbours always fit (one tab, one blank on each shared edge). */
export function edgesFor(rows: number, cols: number, seed: number): Edges[] {
  const random = rng(seed ^ 0x9e3779b9);
  const sign = (): Edge => (random() < 0.5 ? 1 : -1);
  // horizontal seams below row r (r = 0..rows-2), vertical seams right of col c (c = 0..cols-2)
  const hSeam = Array.from({ length: rows - 1 }, () => Array.from({ length: cols }, sign));
  const vSeam = Array.from({ length: rows }, () => Array.from({ length: cols - 1 }, sign));
  const edges: Edges[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      edges.push({
        top: r === 0 ? 0 : ((-hSeam[r - 1][c]) as Edge),
        bottom: r === rows - 1 ? 0 : hSeam[r][c],
        left: c === 0 ? 0 : ((-vSeam[r][c - 1]) as Edge),
        right: c === cols - 1 ? 0 : vSeam[r][c],
      });
    }
  }
  return edges;
}

/**
 * SVG path of one piece, in its own box: the cell sits at (t, t) and tabs reach
 * t beyond it. Each tab is a mirror-symmetric knob, so neighbouring edges match.
 */
export function piecePath(edges: Edges, w: number, h: number, t: number): string {
  const parts: string[] = [`M${t} ${t}`];
  const side = (x0: number, y0: number, ux: number, uy: number, nx: number, ny: number, len: number, kind: Edge) => {
    const p = (a: number, b: number) => `${(x0 + ux * a + nx * b).toFixed(2)} ${(y0 + uy * a + ny * b).toFixed(2)}`;
    if (kind === 0) {
      parts.push(`L${p(len, 0)}`);
      return;
    }
    const d = t * 0.95 * kind;
    parts.push(
      `L${p(len * 0.36, 0)}`,
      `C${p(len * 0.42, d * 0.1)} ${p(len * 0.28, d * 0.95)} ${p(len * 0.5, d)}`,
      `C${p(len * 0.72, d * 0.95)} ${p(len * 0.58, d * 0.1)} ${p(len * 0.64, 0)}`,
      `L${p(len, 0)}`,
    );
  };
  side(t, t, 1, 0, 0, -1, w, edges.top);
  side(t + w, t, 0, 1, 1, 0, h, edges.right);
  side(t + w, t + h, -1, 0, 0, 1, w, edges.bottom);
  side(t, t + h, 0, -1, -1, 0, h, edges.left);
  parts.push("Z");
  return parts.join(" ");
}

/** Keep a piece (and its tabs) inside the play area. */
export function clampToArea(s: Pick<JigsawState, "rows" | "cols">, p: Point): Point {
  const { w, h } = cellSize(s);
  const t = tabSize(s);
  return {
    x: Math.min(AREA.x1 - w - t, Math.max(AREA.x0 + t, p.x)),
    y: Math.min(AREA.y1 - h - t, Math.max(AREA.y0 + t, p.y)),
  };
}

/** Random spots in the margins and the tray, never on the board. */
function scatter(rows: number, cols: number, seed: number): Point[] {
  const s = { rows, cols };
  const { w, h } = cellSize(s);
  const t = tabSize(s);
  const random = rng(seed);
  const gap = 8;
  const regions = [
    { x0: AREA.x0 + t, x1: -w - t - gap, y0: AREA.y0 + t, y1: BOARD.h - h }, // left
    { x0: BOARD.w + t + gap, x1: AREA.x1 - w - t, y0: AREA.y0 + t, y1: BOARD.h - h }, // right
    { x0: AREA.x0 + t, x1: AREA.x1 - w - t, y0: BOARD.h + t + gap, y1: AREA.y1 - h - t }, // tray
  ].filter((r) => r.x1 > r.x0 && r.y1 > r.y0);
  const weights = regions.map((r) => (r.x1 - r.x0) * (r.y1 - r.y0));
  const total = weights.reduce((a, b) => a + b, 0);
  return Array.from({ length: rows * cols }, () => {
    let pick = random() * total;
    let k = 0;
    while (k < regions.length - 1 && pick > weights[k]) pick -= weights[k++];
    const r = regions[k];
    return { x: r.x0 + random() * (r.x1 - r.x0), y: r.y0 + random() * (r.y1 - r.y0) };
  });
}

export function createPuzzle(pieces: PieceCount, seed: number): JigsawState {
  const { rows, cols } = GRID[pieces];
  return {
    pieces,
    rows,
    cols,
    seed,
    pos: scatter(rows, cols, seed),
    placedBy: Array(rows * cols).fill(null),
    moves: 0,
    startedAt: null,
    finishedAt: null,
  };
}

export const placedCount = (s: JigsawState) => s.placedBy.filter((p) => p !== null).length;
export const isSolved = (s: JigsawState) => s.placedBy.every((p) => p !== null);

/**
 * Drop piece `i` at `to`. Close enough to home: it snaps in and locks, credited
 * to `by`. Placed pieces never move again; a solved puzzle ignores drops.
 */
export function dropPiece(s: JigsawState, i: number, to: Point, by: PlayerId, now: number): JigsawState {
  if (!Number.isInteger(i) || i < 0 || i >= s.pos.length) return s;
  if (s.placedBy[i] !== null || s.finishedAt !== null) return s;
  if (!Number.isFinite(to.x) || !Number.isFinite(to.y)) return s;
  const home = homeOf(s, i);
  const snaps = Math.hypot(to.x - home.x, to.y - home.y) <= snapDistance(s);
  const pos = s.pos.slice();
  pos[i] = snaps ? home : clampToArea(s, to);
  const placedBy = s.placedBy.slice();
  if (snaps) placedBy[i] = by;
  const next: JigsawState = { ...s, pos, placedBy, moves: s.moves + 1, startedAt: s.startedAt ?? now };
  return isSolved(next) ? { ...next, finishedAt: now } : next;
}

/** Elapsed solving time in ms (0 before the first move). */
export function elapsed(s: JigsawState, now: number): number {
  if (s.startedAt === null) return 0;
  return (s.finishedAt ?? now) - s.startedAt;
}

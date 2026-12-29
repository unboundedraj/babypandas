/**
 * Bamboo Sweeper rules: clear a bamboo patch tile by tile without stepping
 * into a hidden mud pit. Each open tile shows how many pits touch it. Plain
 * TypeScript: no React, no browser APIs. Moves return a new state and never
 * change the old one. Pits are placed on the first dig, never on or next to
 * it, so the first dig always opens an area.
 */

export type Level = "easy" | "medium" | "hard";
export const LEVELS: Level[] = ["easy", "medium", "hard"];
export const LEVEL_LABEL: Record<Level, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
/** Columns, rows and pits (Hard is wide; `portrait` turns it on its side for phones). */
export const LEVEL_SIZE: Record<Level, { w: number; h: number; pits: number }> = {
  easy: { w: 9, h: 9, pits: 10 },
  medium: { w: 16, h: 16, pits: 40 },
  hard: { w: 30, h: 16, pits: 99 },
};

export type Cover = "hidden" | "open" | "flag";
export type Status = "ready" | "play" | "won" | "lost";

export interface Board {
  level: Level;
  w: number;
  h: number;
  pits: number;
  seed: number;
  /** Per tile, row by row. Empty until the first dig places the pits. */
  pit: boolean[];
  near: number[];
  cover: Cover[];
  status: Status;
  opened: number;
  /** The pit that was stepped in, when lost. */
  boom: number | null;
  /** Digs and chords that changed something. */
  moves: number;
}

export function newBoard(level: Level, seed: number, portrait = false): Board {
  const size = LEVEL_SIZE[level];
  const turn = portrait && size.w > size.h;
  const w = turn ? size.h : size.w;
  const h = turn ? size.w : size.h;
  return {
    level,
    w,
    h,
    pits: size.pits,
    seed: seed >>> 0,
    pit: [],
    near: [],
    cover: Array<Cover>(w * h).fill("hidden"),
    status: "ready",
    opened: 0,
    boom: null,
    moves: 0,
  };
}

/** The tiles around tile `i` (up to 8). */
export function neighbours(b: Pick<Board, "w" | "h">, i: number): number[] {
  const x = i % b.w;
  const y = Math.floor(i / b.w);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < b.w && ny < b.h) out.push(ny * b.w + nx);
    }
  return out;
}

function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Places the pits away from the first dig at `safe` (and its neighbours when there is room). */
function placePits(b: Board, safe: number): { pit: boolean[]; near: number[] } {
  const n = b.w * b.h;
  const keep = new Set([safe, ...neighbours(b, safe)]);
  let spots = [...Array(n).keys()].filter((i) => !keep.has(i));
  if (spots.length < b.pits) spots = [...Array(n).keys()].filter((i) => i !== safe);
  const r = rng(b.seed);
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  const pit = Array<boolean>(n).fill(false);
  for (const i of spots.slice(0, b.pits)) pit[i] = true;
  const near = pit.map((_, i) => neighbours(b, i).filter((j) => pit[j]).length);
  return { pit, near };
}

/** Opens tile `i` and, if it touches no pits, everything connected to it. Returns the tiles opened, in order. */
function flood(b: Board, start: number): number[] {
  const opened: number[] = [];
  const queue = [start];
  while (queue.length) {
    const i = queue.shift()!;
    if (b.cover[i] !== "hidden") continue;
    b.cover[i] = "open";
    opened.push(i);
    if (b.near[i] === 0 && !b.pit[i]) for (const j of neighbours(b, i)) if (b.cover[j] === "hidden") queue.push(j);
  }
  return opened;
}

function finish(b: Board) {
  if (b.status === "lost") {
    // Show every pit; flags on safe tiles stay so the board can show them as wrong.
    return;
  }
  if (b.opened === b.w * b.h - b.pits) {
    b.status = "won";
    for (let i = 0; i < b.pit.length; i++) if (b.pit[i]) b.cover[i] = "flag";
  }
}

function copy(b: Board): Board {
  return { ...b, cover: b.cover.slice() };
}

export interface DigResult {
  board: Board;
  /** Tiles opened by this move, nearest the dug tile first (for the ripple). */
  opened: number[];
}

/** Digs tile `i`. Flags and open tiles are left alone (use `chord` on open numbers). */
export function dig(b: Board, i: number): DigResult {
  if (b.status === "won" || b.status === "lost" || i < 0 || i >= b.w * b.h || b.cover[i] !== "hidden") return { board: b, opened: [] };
  const next = copy(b);
  if (next.status === "ready") {
    Object.assign(next, placePits(next, i));
    next.status = "play";
  }
  next.moves++;
  if (next.pit[i]) {
    next.cover[i] = "open";
    next.status = "lost";
    next.boom = i;
    return { board: next, opened: [i] };
  }
  const opened = flood(next, i);
  next.opened += opened.length;
  finish(next);
  return { board: next, opened };
}

/** On an open number whose flags around it match it, digs all its other hidden neighbours. */
export function chord(b: Board, i: number): DigResult {
  if (b.status !== "play" || b.cover[i] !== "open" || b.near[i] === 0) return { board: b, opened: [] };
  const around = neighbours(b, i);
  const flags = around.filter((j) => b.cover[j] === "flag").length;
  const hidden = around.filter((j) => b.cover[j] === "hidden");
  if (flags !== b.near[i] || hidden.length === 0) return { board: b, opened: [] };
  const next = copy(b);
  next.moves++;
  const opened: number[] = [];
  for (const j of hidden) {
    if (next.cover[j] !== "hidden") continue;
    if (next.pit[j]) {
      next.cover[j] = "open";
      next.status = "lost";
      next.boom = j;
      opened.push(j);
      return { board: next, opened };
    }
    opened.push(...flood(next, j));
  }
  next.opened += opened.length;
  finish(next);
  return { board: next, opened };
}

/** Puts a flag on a hidden tile or takes it off. */
export function toggleFlag(b: Board, i: number): Board {
  if (b.status === "won" || b.status === "lost" || i < 0 || i >= b.w * b.h || b.cover[i] === "open") return b;
  const next = copy(b);
  next.cover[i] = next.cover[i] === "flag" ? "hidden" : "flag";
  return next;
}

/** Pits not yet flagged (can go below zero when too many flags are placed). */
export function pitsLeft(b: Board): number {
  return b.pits - b.cover.filter((c) => c === "flag").length;
}

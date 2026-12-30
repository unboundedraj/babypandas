/**
 * Dim Sum Crush: swap neighbouring dim sum to make lines of three or more.
 * Four in a row makes a striped piece (clears its row or column when
 * matched), an L or T makes a bomb (clears around it), five in a row makes
 * a rainbow mooncake (swap it with anything to clear all of that kind).
 * Reach the level's score within its moves; more points, more stars.
 *
 * Plain TypeScript, immutable. A move returns the steps it took (each clear
 * and fall) so the board can animate them. Tiles keep ids. Seeded.
 */

export const SIZE = 8;
export const KINDS = ["Dumpling", "Bao", "Egg Tart", "Sesame Ball", "Shumai", "Spring Roll"] as const;

export type Special = "none" | "row" | "col" | "bomb" | "rainbow";
export interface Tile {
  id: number;
  /** Kind index; a rainbow has kind -1. */
  kind: number;
  special: Special;
}
export type Board = (Tile | null)[];

export interface Level {
  moves: number;
  target: number;
  kinds: number;
}
export const LEVELS: Level[] = Array.from({ length: 15 }, (_, i) => ({
  moves: 22 + Math.floor(i / 3) * 2,
  target: 2400 + i * 900 + Math.floor(i / 5) * 1500,
  kinds: i < 4 ? 5 : 6,
}));
export const starsFor = (level: number, score: number) => {
  const t = LEVELS[level - 1].target;
  return score >= t * 2 ? 3 : score >= t * 1.5 ? 2 : score >= t ? 1 : 0;
};

export interface Game {
  level: number;
  board: Board;
  score: number;
  moves: number;
  seed: number;
  nextId: number;
  phase: "play" | "won" | "lost";
}

export interface StepFrame {
  /** Tiles cleared at this step (with where they were). */
  cleared: { tile: Tile; at: number }[];
  /** Specials made at this step. */
  made: { tile: Tile; at: number }[];
  /** The board after the clear, the fall and the refill. */
  board: Board;
  points: number;
}

export interface MoveResult {
  game: Game;
  ok: boolean;
  frames: StepFrame[];
}

function rand(g: { seed: number }) {
  g.seed = (g.seed + 0x6d2b79f5) >>> 0;
  let t = g.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const rc = (i: number) => [Math.floor(i / SIZE), i % SIZE] as const;
export const idx = (r: number, c: number) => r * SIZE + c;
export const adjacent = (a: number, b: number) => {
  const [ar, ac] = rc(a);
  const [br, bc] = rc(b);
  return Math.abs(ar - br) + Math.abs(ac - bc) === 1;
};

const kindAt = (b: Board, i: number) => b[i]?.kind ?? -2;

/** Runs of three or more of one kind (rainbows never match). */
export function runs(b: Board): { cells: number[]; dir: "h" | "v" }[] {
  const out: { cells: number[]; dir: "h" | "v" }[] = [];
  for (const dir of ["h", "v"] as const)
    for (let a = 0; a < SIZE; a++) {
      let start = 0;
      for (let k = 1; k <= SIZE; k++) {
        const cur = k < SIZE ? kindAt(b, dir === "h" ? idx(a, k) : idx(k, a)) : -3;
        const first = kindAt(b, dir === "h" ? idx(a, start) : idx(start, a));
        if (cur !== first || first < 0) {
          if (k - start >= 3 && first >= 0) out.push({ cells: Array.from({ length: k - start }, (_, j) => (dir === "h" ? idx(a, start + j) : idx(start + j, a))), dir });
          start = k;
        }
      }
    }
  return out;
}

function fill(g: { seed: number; nextId: number }, kinds: number): Tile {
  return { id: g.nextId++, kind: Math.floor(rand(g) * kinds), special: "none" };
}

/** Is there any swap that would make a match (or use a rainbow)? */
export function hasMove(b: Board): boolean {
  for (let i = 0; i < SIZE * SIZE; i++) {
    if (b[i]?.special === "rainbow") return true;
    for (const j of [i + 1, i + SIZE]) {
      if (j >= SIZE * SIZE || !adjacent(i, j)) continue;
      const t = b.slice();
      [t[i], t[j]] = [t[j], t[i]];
      if (runs(t).length) return true;
    }
  }
  return false;
}

function deal(g: { seed: number; nextId: number }, kinds: number): Board {
  for (let tries = 0; tries < 200; tries++) {
    const b: Board = [];
    for (let i = 0; i < SIZE * SIZE; i++) {
      let t: Tile;
      // Avoid starting matches.
      do t = fill(g, kinds);
      while ((i % SIZE >= 2 && kindAt(b, i - 1) === t.kind && kindAt(b, i - 2) === t.kind) || (i >= SIZE * 2 && kindAt(b, i - SIZE) === t.kind && kindAt(b, i - SIZE * 2) === t.kind));
      b.push(t);
    }
    if (hasMove(b)) return b;
  }
  throw new Error("could not deal a board");
}

export function newGame(level: number, seed: number): Game {
  const g = { seed: seed >>> 0, nextId: 1 };
  const board = deal(g, LEVELS[level - 1].kinds);
  return { level, board, score: 0, moves: LEVELS[level - 1].moves, seed: g.seed, nextId: g.nextId, phase: "play" };
}

/** Cells a special clears when it goes off. */
function blast(b: Board, at: number, s: Special, rainbowKind: number): number[] {
  const [r, c] = rc(at);
  if (s === "row") return Array.from({ length: SIZE }, (_, k) => idx(r, k));
  if (s === "col") return Array.from({ length: SIZE }, (_, k) => idx(k, c));
  if (s === "bomb") {
    const out: number[] = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (r + dr >= 0 && r + dr < SIZE && c + dc >= 0 && c + dc < SIZE) out.push(idx(r + dr, c + dc));
    return out;
  }
  if (s === "rainbow") return b.map((t, i) => (t && t.kind === rainbowKind ? i : -1)).filter((i) => i >= 0).concat(at);
  return [at];
}

/** Clears a set of cells, setting off any specials among them (chains). */
function clearCells(b: Board, start: Set<number>, rainbowKind: number): Set<number> {
  const out = new Set<number>();
  const queue = [...start];
  while (queue.length) {
    const i = queue.pop()!;
    if (out.has(i) || !b[i]) continue;
    out.add(i);
    const t = b[i]!;
    if (t.special !== "none") for (const j of blast(b, i, t.special, t.kind >= 0 ? t.kind : rainbowKind)) if (!out.has(j)) queue.push(j);
  }
  return out;
}

function settle(g: { seed: number; nextId: number }, b: Board, kinds: number) {
  for (let c = 0; c < SIZE; c++) {
    const col: Tile[] = [];
    for (let r = SIZE - 1; r >= 0; r--) if (b[idx(r, c)]) col.push(b[idx(r, c)]!);
    for (let r = SIZE - 1, k = 0; r >= 0; r--, k++) b[idx(r, c)] = col[k] ?? fill(g, kinds);
  }
}

/** Swaps two neighbouring tiles; returns the new game and the steps it took, or ok: false if it makes no match. */
export function swap(game: Game, a: number, b: number): MoveResult {
  if (game.phase !== "play" || !adjacent(a, b)) return { game, ok: false, frames: [] };
  const g: Game = { ...game, board: game.board.slice() };
  const kinds = LEVELS[g.level - 1].kinds;
  const board = g.board;
  [board[a], board[b]] = [board[b], board[a]];
  const ta = board[b]!;
  const tb = board[a]!;
  const frames: StepFrame[] = [];
  let chain = 0;
  // A rainbow swapped with a tile clears every tile of that kind.
  const rainbow = ta.special === "rainbow" ? b : tb.special === "rainbow" ? a : -1;
  let pending: Set<number> | null = null;
  let rainbowKind = -1;
  if (rainbow >= 0) {
    const other = rainbow === a ? b : a;
    rainbowKind = board[other]!.kind >= 0 ? board[other]!.kind : Math.floor(rand(g) * kinds);
    pending = new Set([rainbow, ...board.map((t, i) => (t && t.kind === rainbowKind ? i : -1)).filter((i) => i >= 0)]);
  } else if (!runs(board).length) {
    return { game, ok: false, frames: [] };
  }
  for (;;) {
    const made: { tile: Tile; at: number }[] = [];
    let toClear: Set<number>;
    if (pending) {
      toClear = pending;
      pending = null;
    } else {
      const found = runs(board);
      if (!found.length) break;
      toClear = new Set(found.flatMap((r) => r.cells));
      // Specials from long lines and crossings, placed at the swapped cell when it's part of the match.
      const used = new Set<number>();
      const place = (cells: number[]) => cells.find((i) => (i === a || i === b) && chain === 0) ?? cells[Math.floor(cells.length / 2)];
      for (const r of found) {
        for (const o of found) {
          if (o === r || r.dir === o.dir) continue;
          const cross = r.cells.find((i) => o.cells.includes(i));
          if (cross !== undefined && !used.has(cross)) {
            used.add(cross);
            made.push({ tile: { id: g.nextId++, kind: board[cross]!.kind, special: "bomb" }, at: cross });
          }
        }
      }
      for (const r of found) {
        if (r.cells.some((i) => used.has(i))) continue;
        if (r.cells.length >= 5) {
          const at = place(r.cells);
          used.add(at);
          made.push({ tile: { id: g.nextId++, kind: -1, special: "rainbow" }, at });
        } else if (r.cells.length === 4) {
          const at = place(r.cells);
          used.add(at);
          made.push({ tile: { id: g.nextId++, kind: board[at]!.kind, special: r.dir === "h" ? "col" : "row" }, at });
        }
      }
    }
    const cleared = clearCells(board, toClear, rainbowKind);
    const list = [...cleared].map((i) => ({ tile: board[i]!, at: i }));
    for (const i of cleared) board[i] = null;
    for (const m of made) board[m.at] = m.tile;
    const points = list.length * 20 * (chain + 1) + made.length * 60;
    g.score += points;
    settle(g, board, kinds);
    frames.push({ cleared: list, made, board: board.slice(), points });
    chain++;
    if (chain > 40) break;
  }
  g.moves--;
  // No moves left on the board: shuffle (keeping the tiles).
  if (!hasMove(board)) {
    for (let tries = 0; tries < 100; tries++) {
      for (let i = board.length - 1; i > 0; i--) {
        const j = Math.floor(rand(g) * (i + 1));
        [board[i], board[j]] = [board[j], board[i]];
      }
      if (hasMove(board) && !runs(board).length) break;
    }
    frames.push({ cleared: [], made: [], board: board.slice(), points: 0 });
  }
  g.board = board;
  if (g.moves <= 0) g.phase = g.score >= LEVELS[g.level - 1].target ? "won" : "lost";
  return { game: g, ok: true, frames };
}

/** A swap that makes a match (for hints), or null. */
export function findMove(b: Board): [number, number] | null {
  for (let i = 0; i < SIZE * SIZE; i++) {
    for (const j of [i + 1, i + SIZE]) {
      if (j >= SIZE * SIZE || !adjacent(i, j)) continue;
      if (b[i]?.special === "rainbow" || b[j]?.special === "rainbow") return [i, j];
      const t = b.slice();
      [t[i], t[j]] = [t[j], t[i]];
      if (runs(t).length) return [i, j];
    }
  }
  return null;
}

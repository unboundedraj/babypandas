/**
 * Bamboo Blocks: falling-block puzzle. Seven shapes of four tiles fall into a
 * 10 × 20 well; fill a row to clear it. Shapes rotate with wall kicks, come
 * from a shuffled bag of seven, can be held once per drop, and lock after a
 * short delay on the ground. Scoring rewards several rows at once, T-spins,
 * back-to-back big clears and combos; every ten rows raises the level and the
 * speed. The game ends when a new shape has no room.
 *
 * Plain TypeScript, fixed step, seeded, no browser APIs. Mutable state, like
 * the other arcade engines; the play screen owns one State.
 */

export const W = 10;
export const H = 20;
/** Two hidden rows above the well where shapes appear. */
export const HIDDEN = 2;
export const ROWS = H + HIDDEN;
export const STEP = 1 / 60;
export const LOCK_DELAY = 0.5;
export const MAX_LOCK_RESETS = 15;
export const CLEAR_TIME = 0.28;

export type Kind = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const KIND_NAMES = ["", "I", "O", "T", "S", "Z", "J", "L"] as const;

/** Cells of each shape in its spawn rotation, in a 4 × 4 box (y down). */
const SHAPES: Record<Kind, [number, number][]> = {
  1: [[0, 1], [1, 1], [2, 1], [3, 1]],
  2: [[1, 0], [2, 0], [1, 1], [2, 1]],
  3: [[1, 0], [0, 1], [1, 1], [2, 1]],
  4: [[1, 0], [2, 0], [0, 1], [1, 1]],
  5: [[0, 0], [1, 0], [1, 1], [2, 1]],
  6: [[0, 0], [0, 1], [1, 1], [2, 1]],
  7: [[2, 0], [0, 1], [1, 1], [2, 1]],
};

/** Cells of a shape at a rotation (0..3, clockwise). */
export function cellsOf(kind: Kind, rot: number): [number, number][] {
  let cells = SHAPES[kind];
  if (kind === 2) return cells;
  const size = kind === 1 ? 4 : 3;
  for (let r = 0; r < ((rot % 4) + 4) % 4; r++) cells = cells.map(([x, y]) => [size - 1 - y, x]);
  return cells;
}

// Wall kicks (x right, y up, as usually written), from rotation a to b.
const KICKS: Record<string, [number, number][]> = {
  "0>1": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "1>0": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  "1>2": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  "2>1": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "2>3": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  "3>2": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "3>0": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "0>3": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};
const I_KICKS: Record<string, [number, number][]> = {
  "0>1": [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  "1>0": [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  "1>2": [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  "2>1": [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  "2>3": [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  "3>2": [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  "3>0": [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  "0>3": [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

export interface Piece {
  kind: Kind;
  rot: number;
  x: number;
  y: number;
}

export type BlockEvent =
  | { type: "move" }
  | { type: "rotate" }
  | { type: "land" }
  | { type: "lock"; cells: [number, number][]; kind: Kind }
  | { type: "hardDrop"; cells: number; from: [number, number][]; kind: Kind }
  | { type: "hold" }
  | { type: "clear"; rows: number[]; tspin: boolean; b2b: boolean; combo: number; points: number; perfect: boolean }
  | { type: "level"; level: number }
  | { type: "over" };

export interface State {
  grid: number[];
  cur: Piece | null;
  hold: Kind | null;
  holdUsed: boolean;
  queue: Kind[];
  seed: number;
  score: number;
  lines: number;
  level: number;
  startLevel: number;
  /** Rows of the current gravity step done so far. */
  fall: number;
  lockTimer: number;
  lockResets: number;
  lowest: number;
  soft: boolean;
  lastRotate: boolean;
  combo: number;
  b2b: boolean;
  clearing: { rows: number[]; t: number } | null;
  over: boolean;
  time: number;
  pieces: number;
  tetrises: number;
  tspins: number;
  events: BlockEvent[];
}

function rand(s: { seed: number }) {
  s.seed = (s.seed + 0x6d2b79f5) >>> 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function refill(s: State) {
  while (s.queue.length < 7) {
    const bag: Kind[] = [1, 2, 3, 4, 5, 6, 7];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(rand(s) * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    s.queue.push(...bag);
  }
}

/** Seconds per row at a level (the usual speed curve, capped). */
export function gravity(level: number) {
  const l = Math.min(level, 20);
  return Math.max(1 / 60, Math.pow(0.8 - (l - 1) * 0.007, l - 1));
}

export function at(s: State, x: number, y: number) {
  return x < 0 || x >= W || y >= ROWS ? -1 : y < 0 ? 0 : s.grid[y * W + x];
}

export function fits(s: State, p: Piece) {
  for (const [cx, cy] of cellsOf(p.kind, p.rot)) if (at(s, p.x + cx, p.y + cy) !== 0) return false;
  return true;
}

export function pieceCells(p: Piece): [number, number][] {
  return cellsOf(p.kind, p.rot).map(([x, y]) => [p.x + x, p.y + y]);
}

/** Where the current shape would land. */
export function ghostY(s: State): number {
  if (!s.cur) return 0;
  let y = s.cur.y;
  while (fits(s, { ...s.cur, y: y + 1 })) y++;
  return y;
}

function spawn(s: State, kind?: Kind) {
  refill(s);
  const k = kind ?? s.queue.shift()!;
  refill(s);
  const p: Piece = { kind: k, rot: 0, x: k === 2 ? 3 : 3, y: 0 };
  s.lockTimer = 0;
  s.lockResets = 0;
  s.fall = 0;
  s.lastRotate = false;
  s.lowest = p.y;
  if (!fits(s, p)) {
    s.cur = null;
    s.over = true;
    s.events.push({ type: "over" });
    return;
  }
  s.cur = p;
  // A shape drops one row at once if it can, so it shows in the well.
  if (fits(s, { ...p, y: p.y + 1 })) p.y++;
  s.lowest = p.y;
}

export function newGame(seed = 1, startLevel = 1): State {
  const s: State = {
    grid: new Array(W * ROWS).fill(0),
    cur: null,
    hold: null,
    holdUsed: false,
    queue: [],
    seed: seed >>> 0,
    score: 0,
    lines: 0,
    level: startLevel,
    startLevel,
    fall: 0,
    lockTimer: 0,
    lockResets: 0,
    lowest: 0,
    soft: false,
    lastRotate: false,
    combo: -1,
    b2b: false,
    clearing: null,
    over: false,
    time: 0,
    pieces: 0,
    tetrises: 0,
    tspins: 0,
    events: [],
  };
  spawn(s);
  return s;
}

const grounded = (s: State) => !!s.cur && !fits(s, { ...s.cur, y: s.cur.y + 1 });

/** A successful move or turn on the ground resets the lock delay (a limited number of times). */
function touched(s: State) {
  if (!s.cur) return;
  if (s.cur.y > s.lowest) {
    s.lowest = s.cur.y;
    s.lockResets = 0;
  }
  if (grounded(s) && s.lockResets < MAX_LOCK_RESETS) {
    s.lockTimer = 0;
    s.lockResets++;
  }
}

const live = (s: State) => !s.over && !s.clearing && !!s.cur;

export function move(s: State, dx: number): boolean {
  if (!live(s)) return false;
  const p = { ...s.cur!, x: s.cur!.x + dx };
  if (!fits(s, p)) return false;
  s.cur = p;
  s.lastRotate = false;
  touched(s);
  s.events.push({ type: "move" });
  return true;
}

export function rotate(s: State, dir: 1 | -1): boolean {
  if (!live(s)) return false;
  const c = s.cur!;
  if (c.kind === 2) return false;
  const to = (c.rot + dir + 4) % 4;
  const table = c.kind === 1 ? I_KICKS : KICKS;
  for (const [kx, ky] of table[`${c.rot}>${to}`]) {
    const p = { ...c, rot: to, x: c.x + kx, y: c.y - ky };
    if (fits(s, p)) {
      s.cur = p;
      s.lastRotate = true;
      touched(s);
      s.events.push({ type: "rotate" });
      return true;
    }
  }
  return false;
}

export function setSoft(s: State, on: boolean) {
  s.soft = on;
}

export function hardDrop(s: State) {
  if (!live(s)) return;
  const from = pieceCells(s.cur!);
  const y = ghostY(s);
  const d = y - s.cur!.y;
  if (d > 0) s.lastRotate = false;
  s.cur = { ...s.cur!, y };
  s.score += d * 2;
  s.events.push({ type: "hardDrop", cells: d, from, kind: s.cur.kind });
  lock(s);
}

export function hold(s: State) {
  if (!live(s) || s.holdUsed) return;
  const k = s.cur!.kind;
  const swap = s.hold;
  s.hold = k;
  s.holdUsed = true;
  s.events.push({ type: "hold" });
  spawn(s, swap ?? undefined);
}

/** T-spin: a T that last turned, with three of its four corners filled. */
function isTSpin(s: State) {
  const c = s.cur!;
  if (c.kind !== 3 || !s.lastRotate) return false;
  let n = 0;
  for (const [dx, dy] of [[0, 0], [2, 0], [0, 2], [2, 2]]) if (at(s, c.x + dx, c.y + dy) !== 0) n++;
  return n >= 3;
}

function lock(s: State) {
  const c = s.cur!;
  const tspin = isTSpin(s);
  const cells = pieceCells(c);
  for (const [x, y] of cells) if (y >= 0) s.grid[y * W + x] = c.kind;
  s.cur = null;
  s.pieces++;
  s.events.push({ type: "lock", cells, kind: c.kind });
  // Locked wholly above the well: the stack has topped out.
  if (cells.every(([, y]) => y < HIDDEN)) {
    s.over = true;
    s.events.push({ type: "over" });
    return;
  }
  const rows: number[] = [];
  for (let y = 0; y < ROWS; y++) {
    let full = true;
    for (let x = 0; x < W; x++) if (!s.grid[y * W + x]) full = false;
    if (full) rows.push(y);
  }
  const n = rows.length;
  if (tspin) s.tspins++;
  if (n === 0) {
    s.combo = -1;
    if (tspin) {
      const pts = 400 * s.level;
      s.score += pts;
      s.events.push({ type: "clear", rows: [], tspin: true, b2b: false, combo: 0, points: pts, perfect: false });
    }
    s.holdUsed = false;
    spawn(s);
    return;
  }
  const base = tspin ? [0, 800, 1200, 1600][Math.min(n, 3)] : [0, 100, 300, 500, 800][n];
  const big = tspin || n === 4;
  const b2b = big && s.b2b;
  s.combo++;
  let pts = base * s.level;
  if (b2b) pts = Math.floor(pts * 1.5);
  pts += 50 * Math.max(0, s.combo) * s.level;
  // A clear that empties the well.
  const left = s.grid.filter(Boolean).length - n * W;
  const perfect = left === 0;
  if (perfect) pts += [0, 800, 1200, 1800, 2000][n] * s.level;
  s.score += pts;
  s.b2b = big ? true : false;
  if (n === 4) s.tetrises++;
  s.events.push({ type: "clear", rows, tspin, b2b, combo: s.combo, points: pts, perfect });
  s.clearing = { rows, t: CLEAR_TIME };
}

function collapse(s: State, rows: number[]) {
  const keep: number[][] = [];
  for (let y = 0; y < ROWS; y++) if (!rows.includes(y)) keep.push(s.grid.slice(y * W, y * W + W));
  const empty = Array.from({ length: rows.length }, () => new Array(W).fill(0));
  s.grid = [...empty, ...keep].flat();
  const before = s.level;
  s.lines += rows.length;
  s.level = Math.max(s.startLevel, Math.floor(s.lines / 10) + 1);
  if (s.level > before) s.events.push({ type: "level", level: s.level });
}

export function step(s: State) {
  if (s.over) return;
  s.time += STEP;
  if (s.clearing) {
    s.clearing.t -= STEP;
    if (s.clearing.t <= 0) {
      collapse(s, s.clearing.rows);
      s.clearing = null;
      s.holdUsed = false;
      spawn(s);
    }
    return;
  }
  if (!s.cur) return;
  const g = gravity(s.level);
  const per = s.soft ? Math.min(g, 1 / 20) : g;
  if (!grounded(s)) {
    s.fall += STEP / per;
    while (s.fall >= 1 && !grounded(s)) {
      s.fall -= 1;
      s.cur = { ...s.cur!, y: s.cur!.y + 1 };
      s.lastRotate = false;
      if (s.soft) s.score += 1;
      if (s.cur.y > s.lowest) {
        s.lowest = s.cur.y;
        s.lockResets = 0;
      }
      if (grounded(s)) s.events.push({ type: "land" });
    }
    if (grounded(s)) s.fall = 0;
    s.lockTimer = 0;
  } else {
    s.lockTimer += STEP;
    if (s.lockTimer >= LOCK_DELAY || s.lockResets >= MAX_LOCK_RESETS) lock(s);
  }
}

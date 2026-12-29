/**
 * Lantern Pop: shoot paper lanterns into a cluster hanging from the top.
 * A lantern sticks where it lands; three or more of one colour together pop,
 * and any lanterns no longer hanging from the top drop away. After a few
 * shots without a pop the whole cluster comes down a row. Clear it for the
 * next level; let it reach the bottom line and the night is over.
 *
 * Plain TypeScript, seeded, fixed 60 Hz steps (state changed in place).
 * Hex grid: rows alternate between full rows and rows shifted by a radius.
 */

export const R = 18;
export const COLS = 11;
export const W = COLS * R * 2; // 396
export const H = 640;
export const TOP = 6;
export const ROW_H = R * Math.sqrt(3);
export const LAUNCH = { x: W / 2, y: H - 56 };
/** Lanterns may not hang below this line. */
export const DANGER = H - 118;
export const SPEED = 900;
export const STEP = 1 / 60;
export const MIN_ANGLE = 0.16;
export const COLORS = 6;

export type LanternEvent =
  | { type: "fire"; color: number }
  | { type: "bounce"; x: number; y: number }
  | { type: "stick"; r: number; c: number; color: number }
  | { type: "pop"; cells: { r: number; c: number; color: number }[] }
  | { type: "drop"; cells: { r: number; c: number; color: number }[] }
  | { type: "lower" }
  | { type: "clear"; level: number }
  | { type: "over" };

export interface State {
  /** grid[r][c] = colour index, or -1. Shifted rows use only COLS - 1 cells. */
  grid: number[][];
  /** Which row parity is shifted (flips when the ceiling comes down). */
  parity: 0 | 1;
  level: number;
  colors: number;
  shot: { x: number; y: number; vx: number; vy: number; color: number } | null;
  current: number;
  next: number;
  /** Shots since the last pop; at `perRow` the cluster comes down. */
  misses: number;
  perRow: number;
  score: number;
  popped: number;
  phase: "play" | "over";
  seed: number;
  events: LanternEvent[];
}

function rand(s: { seed: number }): number {
  s.seed = (s.seed + 0x6d2b79f5) >>> 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const shifted = (s: Pick<State, "parity">, r: number) => (r + s.parity) % 2 === 1;
export const rowCells = (s: Pick<State, "parity">, r: number) => (shifted(s, r) ? COLS - 1 : COLS);
export function cellCenter(s: Pick<State, "parity">, r: number, c: number) {
  return { x: R + c * 2 * R + (shifted(s, r) ? R : 0), y: TOP + R + r * ROW_H };
}

export function neighbours(s: Pick<State, "parity">, r: number, c: number): [number, number][] {
  const sh = shifted(s, r);
  const out: [number, number][] = [
    [r, c - 1],
    [r, c + 1],
  ];
  const d = sh ? [0, 1] : [-1, 0];
  for (const dr of [-1, 1]) for (const dc of d) out.push([r + dr, c + dc]);
  return out.filter(([rr, cc]) => rr >= 0 && cc >= 0 && cc < rowCells(s, rr));
}

const at = (s: State, r: number, c: number) => (r >= 0 && r < s.grid.length && c >= 0 && c < rowCells(s, r) ? s.grid[r][c] : -1);

function ensureRows(s: State, rows: number) {
  while (s.grid.length < rows) s.grid.push(Array(COLS).fill(-1));
}

/** Colours still on the board (the launcher only loads those). */
export function colorsLeft(s: State): number[] {
  const set = new Set<number>();
  for (const row of s.grid) for (const v of row) if (v >= 0) set.add(v);
  return [...set].sort((a, b) => a - b);
}

function pick(s: State): number {
  const left = colorsLeft(s);
  const pool = left.length ? left : Array.from({ length: s.colors }, (_, i) => i);
  return pool[Math.floor(rand(s) * pool.length)];
}

function fillLevel(s: State) {
  s.colors = Math.min(COLORS, 3 + Math.floor((s.level + 1) / 2));
  const rows = Math.min(10, 5 + s.level);
  s.grid = [];
  s.parity = 0;
  for (let r = 0; r < rows; r++) {
    const row = Array(COLS).fill(-1);
    for (let c = 0; c < rowCells(s, r); c++) {
      // Some runs of the same colour so it feels like clusters, not noise.
      const left = c > 0 ? row[c - 1] : -1;
      const above = r > 0 ? s.grid[r - 1][c] : -1;
      const x = rand(s);
      row[c] = x < 0.3 && left >= 0 ? left : x < 0.5 && above >= 0 ? above : Math.floor(rand(s) * s.colors);
    }
    s.grid.push(row);
  }
  s.perRow = Math.max(4, 8 - Math.floor(s.level / 2));
  s.misses = 0;
}

export function newGame(seed: number): State {
  const s: State = { grid: [], parity: 0, level: 1, colors: 4, shot: null, current: 0, next: 0, misses: 0, perRow: 8, score: 0, popped: 0, phase: "play", seed: seed >>> 0, events: [] };
  fillLevel(s);
  s.current = pick(s);
  s.next = pick(s);
  return s;
}

/** Clamp an aim angle (radians, 0 = right, measured upwards) to the allowed fan. */
export const clampAim = (a: number) => Math.max(MIN_ANGLE, Math.min(Math.PI - MIN_ANGLE, a));

/** Whether a lantern centred at (x, y) touches the cluster or the top. */
function touches(s: State, x: number, y: number): boolean {
  if (y - R <= TOP) return true;
  const r0 = Math.max(0, Math.floor((y - TOP - R) / ROW_H) - 1);
  for (let r = r0; r <= r0 + 3 && r < s.grid.length; r++)
    for (let c = 0; c < rowCells(s, r); c++) {
      if (s.grid[r][c] < 0) continue;
      const p = cellCenter(s, r, c);
      if (Math.hypot(p.x - x, p.y - y) < R * 1.8) return true;
    }
  return false;
}

/** The aim line: points the shot passes through until it would stick (for drawing). */
export function trace(s: State, angle: number, maxLen = 900): { x: number; y: number }[] {
  const a = clampAim(angle);
  let x = LAUNCH.x;
  let y = LAUNCH.y;
  let vx = Math.cos(a);
  const vy = -Math.sin(a);
  const pts = [{ x, y }];
  let len = 0;
  while (len < maxLen) {
    x += vx * 4;
    y += vy * 4;
    len += 4;
    if (x < R) {
      x = R;
      vx = -vx;
      pts.push({ x, y });
    } else if (x > W - R) {
      x = W - R;
      vx = -vx;
      pts.push({ x, y });
    }
    if (touches(s, x, y)) break;
  }
  pts.push({ x, y });
  return pts;
}

export function fire(s: State, angle: number) {
  if (s.phase !== "play" || s.shot) return;
  const a = clampAim(angle);
  s.shot = { x: LAUNCH.x, y: LAUNCH.y, vx: Math.cos(a) * SPEED, vy: -Math.sin(a) * SPEED, color: s.current };
  s.events.push({ type: "fire", color: s.current });
  s.current = s.next;
  s.next = pick(s);
}

export function swap(s: State) {
  if (s.phase !== "play") return;
  [s.current, s.next] = [s.next, s.current];
}

/** The free cell nearest a point (the shot snaps there). */
function nearestFree(s: State, x: number, y: number): [number, number] {
  let best: [number, number] = [0, 0];
  let bd = Infinity;
  const r0 = Math.max(0, Math.round((y - TOP - R) / ROW_H) - 1);
  for (let r = r0; r <= r0 + 2; r++) {
    ensureRows(s, r + 1);
    for (let c = 0; c < rowCells(s, r); c++) {
      if (s.grid[r][c] >= 0) continue;
      const p = cellCenter(s, r, c);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) {
        bd = d;
        best = [r, c];
      }
    }
  }
  return best;
}

function group(s: State, r: number, c: number, sameColor: boolean): [number, number][] {
  const color = at(s, r, c);
  const seen = new Set<string>([`${r},${c}`]);
  const out: [number, number][] = [[r, c]];
  for (let i = 0; i < out.length; i++) {
    const [rr, cc] = out[i];
    for (const [nr, nc] of neighbours(s, rr, cc)) {
      const v = at(s, nr, nc);
      if (v < 0 || (sameColor && v !== color) || seen.has(`${nr},${nc}`)) continue;
      seen.add(`${nr},${nc}`);
      out.push([nr, nc]);
    }
  }
  return out;
}

/** Lanterns not connected to the top row. */
function floating(s: State): [number, number][] {
  const held = new Set<string>();
  const queue: [number, number][] = [];
  for (let c = 0; c < rowCells(s, 0); c++)
    if (at(s, 0, c) >= 0) {
      held.add(`0,${c}`);
      queue.push([0, c]);
    }
  for (let i = 0; i < queue.length; i++)
    for (const [nr, nc] of neighbours(s, queue[i][0], queue[i][1]))
      if (at(s, nr, nc) >= 0 && !held.has(`${nr},${nc}`)) {
        held.add(`${nr},${nc}`);
        queue.push([nr, nc]);
      }
  const out: [number, number][] = [];
  s.grid.forEach((row, r) => row.forEach((v, c) => v >= 0 && c < rowCells(s, r) && !held.has(`${r},${c}`) && out.push([r, c])));
  return out;
}

const lowest = (s: State) => {
  let low = -1;
  s.grid.forEach((row, r) => row.forEach((v, c) => v >= 0 && c < rowCells(s, r) && (low = r)));
  return low;
};

function settle(s: State, r: number, c: number, color: number) {
  ensureRows(s, r + 1);
  s.grid[r][c] = color;
  s.events.push({ type: "stick", r, c, color });
  const same = group(s, r, c, true);
  if (same.length >= 3) {
    const cells = same.map(([rr, cc]) => ({ r: rr, c: cc, color: s.grid[rr][cc] }));
    for (const [rr, cc] of same) s.grid[rr][cc] = -1;
    s.events.push({ type: "pop", cells });
    s.score += same.length * 10;
    s.popped += same.length;
    const drop = floating(s);
    if (drop.length) {
      const cells2 = drop.map(([rr, cc]) => ({ r: rr, c: cc, color: s.grid[rr][cc] }));
      for (const [rr, cc] of drop) s.grid[rr][cc] = -1;
      s.events.push({ type: "drop", cells: cells2 });
      // Dropped lanterns are worth more, and more for big drops.
      s.score += drop.length * 20 * (1 + Math.floor(drop.length / 6));
      s.popped += drop.length;
    }
    s.misses = 0;
  } else {
    s.misses++;
  }
  // Trim empty rows at the bottom.
  while (s.grid.length && s.grid[s.grid.length - 1].every((v) => v < 0)) s.grid.pop();
  if (lowest(s) < 0) {
    s.score += 500 * s.level;
    s.level++;
    s.events.push({ type: "clear", level: s.level });
    fillLevel(s);
    s.current = pick(s);
    s.next = pick(s);
    return;
  }
  if (s.misses >= s.perRow) {
    s.misses = 0;
    lowerCeiling(s);
  }
  if (cellCenter(s, lowest(s), 0).y + R > DANGER) {
    s.phase = "over";
    s.events.push({ type: "over" });
  }
  // The loaded colours must still be on the board.
  const left = colorsLeft(s);
  if (left.length && !left.includes(s.current)) s.current = pick(s);
  if (left.length && !left.includes(s.next)) s.next = pick(s);
}

/** A new row comes in at the top and everything moves down one row. */
export function lowerCeiling(s: State) {
  s.parity = (s.parity ^ 1) as 0 | 1;
  const row = Array(COLS).fill(-1);
  for (let c = 0; c < rowCells(s, 0); c++) row[c] = Math.floor(rand(s) * s.colors);
  s.grid.unshift(row);
  // Re-fit rows whose cell count changed with the parity (a full row's last cell drops off when it becomes shifted).
  s.grid.forEach((rw, r) => {
    for (let c = rowCells(s, r); c < COLS; c++) rw[c] = -1;
  });
  s.events.push({ type: "lower" });
}

export function step(s: State) {
  const sh = s.shot;
  if (!sh || s.phase !== "play") return;
  const sub = 4;
  for (let k = 0; k < sub; k++) {
    sh.x += (sh.vx * STEP) / sub;
    sh.y += (sh.vy * STEP) / sub;
    if (sh.x < R) {
      sh.x = R;
      sh.vx = -sh.vx;
      s.events.push({ type: "bounce", x: sh.x, y: sh.y });
    } else if (sh.x > W - R) {
      sh.x = W - R;
      sh.vx = -sh.vx;
      s.events.push({ type: "bounce", x: sh.x, y: sh.y });
    }
    if (touches(s, sh.x, sh.y)) {
      const [r, c] = nearestFree(s, sh.x, sh.y);
      s.shot = null;
      settle(s, r, c, sh.color);
      return;
    }
  }
}

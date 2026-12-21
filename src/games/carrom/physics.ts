/**
 * Carrom physics: a square board seen from above, plain TypeScript.
 *
 * Deterministic on every device and on the room server, like pool: a fixed
 * time step and only + - * / and Math.sqrt (never Math.sin, Math.cos or
 * Math.hypot), so a shot replayed from its inputs ends exactly the same.
 *
 * Units: the playing surface is 100 × 100 (a real board is 74 cm); x grows to
 * the right, y grows down. Speeds are units per second. The striker is
 * heavier than the carrom men, so it pushes through them.
 */

export const BOARD = 100;
export const MAN_R = 2.15;
export const STRIKER_R = 2.8;
/** Striker mass against a carrom man's (about 15 g and 5.5 g). */
const STRIKER_M = 2.7;

/** A disc drops when its centre is inside a pocket. */
export const POCKET_R = 3.7;
export const POCKETS: readonly { x: number; y: number }[] = [
  { x: 3.4, y: 3.4 },
  { x: BOARD - 3.4, y: 3.4 },
  { x: 3.4, y: BOARD - 3.4 },
  { x: BOARD - 3.4, y: BOARD - 3.4 },
];

/** Distance of the baselines from the edge, and how far along them the striker may sit. */
export const BASE = 15.9;
export const BASE_MIN = 22;
export const BASE_MAX = 78;

export const STEP = 1 / 180;
/** Longest move in one sub-step, so discs can't pass through each other. */
const SUB_MOVE = 1.6;
const MAX_SUB = 5;
const MIN_SPEED = 30;
export const MAX_SPEED = 430;
/** Sliding slow-down on a powdered board (units/s²). */
export const DECEL = 95;
const STOP_SPEED = 1.5;
const HIT_E = 0.9;
const WALL_E = 0.72;
const MAX_STEPS = 180 * 20;

/** A disc: n 0 is the striker, 1 the queen, 2–10 white, 11–19 black. */
export interface Disc {
  n: number;
  x: number;
  y: number;
  /** Pocketed discs are off the board. */
  in: boolean;
}

export interface Flick {
  dx: number;
  dy: number;
  /** 0–1 */
  power: number;
}

export interface SimEvent {
  step: number;
  kind: "hit" | "wall" | "pocket";
  speed: number;
}

export interface SimResult {
  discs: Disc[];
  /** Pocketed discs, in order (0 is the striker). */
  pocketed: number[];
  steps: number;
  events: SimEvent[];
  /** Positions every `record` steps: frames[k][2i], [2i+1] for discs[i] (NaN once pocketed). */
  frames?: Float64Array[];
}

export const radiusOf = (n: number) => (n === 0 ? STRIKER_R : MAN_R);

/** Power to speed, curved so soft shots stay easy to judge. */
export function flickSpeed(power: number) {
  const p = Math.min(1, Math.max(0, power));
  return MIN_SPEED + (MAX_SPEED - MIN_SPEED) * p * Math.sqrt(p);
}

export const shotMs = (steps: number) => Math.round(steps * STEP * 1000);

/** Run one flick until everything stops. `record` keeps positions every that many steps. */
export function simulate(start: readonly Disc[], flick: Flick, record = 0): SimResult {
  const n = start.length;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const vx = new Float64Array(n);
  const vy = new Float64Array(n);
  const r = new Float64Array(n);
  const m = new Float64Array(n);
  const live = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = start[i].x;
    y[i] = start[i].y;
    r[i] = radiusOf(start[i].n);
    m[i] = start[i].n === 0 ? STRIKER_M : 1;
    live[i] = start[i].in ? 0 : 1;
    if (start[i].n === 0) {
      const len = Math.sqrt(flick.dx * flick.dx + flick.dy * flick.dy);
      const v = flickSpeed(flick.power);
      vx[i] = len > 0 ? (flick.dx / len) * v : 0;
      vy[i] = len > 0 ? (flick.dy / len) * v : 0;
    }
  }
  const events: SimEvent[] = [];
  const pocketed: number[] = [];
  const frames: Float64Array[] = [];
  const snap = () => {
    const f = new Float64Array(n * 2);
    for (let i = 0; i < n; i++) {
      f[i * 2] = live[i] ? x[i] : NaN;
      f[i * 2 + 1] = live[i] ? y[i] : NaN;
    }
    frames.push(f);
  };
  if (record) snap();

  let step = 0;
  for (; step < MAX_STEPS; step++) {
    let fastest = 0;
    for (let i = 0; i < n; i++) if (live[i]) fastest = Math.max(fastest, vx[i] * vx[i] + vy[i] * vy[i]);
    if (fastest === 0) break;
    const subs = Math.min(MAX_SUB, Math.max(1, Math.ceil((Math.sqrt(fastest) * STEP) / SUB_MOVE)));
    const dt = STEP / subs;
    for (let sub = 0; sub < subs; sub++) {
      for (let i = 0; i < n; i++) {
        if (!live[i]) continue;
        const sp2 = vx[i] * vx[i] + vy[i] * vy[i];
        if (sp2 === 0) continue;
        const sp = Math.sqrt(sp2);
        let next = sp - DECEL * dt;
        if (next < STOP_SPEED) next = 0;
        vx[i] *= next / sp;
        vy[i] *= next / sp;
        x[i] += vx[i] * dt;
        y[i] += vy[i] * dt;
      }

      // Pockets first, so a disc in a corner drops instead of bouncing off it.
      for (let i = 0; i < n; i++) {
        if (!live[i]) continue;
        for (const p of POCKETS) {
          const ex = x[i] - p.x;
          const ey = y[i] - p.y;
          if (ex * ex + ey * ey >= POCKET_R * POCKET_R) continue;
          live[i] = 0;
          pocketed.push(start[i].n);
          events.push({ step, kind: "pocket", speed: Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]) });
          vx[i] = 0;
          vy[i] = 0;
          break;
        }
      }

      // Disc against disc, in a fixed order.
      for (let i = 0; i < n; i++) {
        if (!live[i]) continue;
        for (let j = i + 1; j < n; j++) {
          if (!live[j] || (vx[i] === 0 && vy[i] === 0 && vx[j] === 0 && vy[j] === 0)) continue;
          const ex = x[j] - x[i];
          const ey = y[j] - y[i];
          const reach = r[i] + r[j];
          const d2 = ex * ex + ey * ey;
          if (d2 >= reach * reach || d2 === 0) continue;
          const d = Math.sqrt(d2);
          const nx = ex / d;
          const ny = ey / d;
          const total = m[i] + m[j];
          const push = reach - d;
          x[i] -= (nx * push * m[j]) / total;
          y[i] -= (ny * push * m[j]) / total;
          x[j] += (nx * push * m[i]) / total;
          y[j] += (ny * push * m[i]) / total;
          const vn = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny;
          if (vn <= 0) continue;
          const imp = (vn * (1 + HIT_E) * m[i] * m[j]) / total;
          vx[i] -= (imp / m[i]) * nx;
          vy[i] -= (imp / m[i]) * ny;
          vx[j] += (imp / m[j]) * nx;
          vy[j] += (imp / m[j]) * ny;
          events.push({ step, kind: "hit", speed: vn });
        }
      }

      // The frame around the board.
      for (let i = 0; i < n; i++) {
        if (!live[i]) continue;
        const lo = r[i];
        const hi = BOARD - r[i];
        if (x[i] < lo || x[i] > hi) {
          const into = x[i] < lo ? vx[i] < 0 : vx[i] > 0;
          x[i] = x[i] < lo ? lo : hi;
          if (into) {
            events.push({ step, kind: "wall", speed: vx[i] < 0 ? -vx[i] : vx[i] });
            vx[i] *= -WALL_E;
            vy[i] *= 0.95;
          }
        }
        if (y[i] < lo || y[i] > hi) {
          const into = y[i] < lo ? vy[i] < 0 : vy[i] > 0;
          y[i] = y[i] < lo ? lo : hi;
          if (into) {
            events.push({ step, kind: "wall", speed: vy[i] < 0 ? -vy[i] : vy[i] });
            vy[i] *= -WALL_E;
            vx[i] *= 0.95;
          }
        }
      }
    }
    if (record && (step + 1) % record === 0) snap();
  }
  if (record) snap();
  return {
    discs: start.map((s, i) => ({ n: s.n, x: live[i] ? x[i] : s.x, y: live[i] ? y[i] : s.y, in: !live[i] })),
    pocketed,
    steps: step + 1,
    events,
    frames: record ? frames : undefined,
  };
}

const HALF_SQRT3 = Math.sqrt(3) / 2;
/** Six directions, 60° apart. */
const HEX: readonly (readonly [number, number])[] = [
  [0, -1],
  [HALF_SQRT3, -0.5],
  [HALF_SQRT3, 0.5],
  [0, 1],
  [-HALF_SQRT3, 0.5],
  [-HALF_SQRT3, -0.5],
];

/** The opening layout: the queen in the middle, then rings of 6 and 12, nine white and nine black. */
export function layout(): Disc[] {
  const mid = BOARD / 2;
  const gap = MAN_R * 2 + 0.03;
  const out: Disc[] = [{ n: 1, x: mid, y: mid, in: false }];
  let white = 2;
  let black = 11;
  HEX.forEach(([hx, hy], i) => {
    const [kx, ky] = HEX[(i + 1) % 6];
    out.push({ n: i % 2 === 0 ? white++ : black++, x: mid + hx * gap, y: mid + hy * gap, in: false });
    out.push({ n: white++, x: mid + hx * gap * 2, y: mid + hy * gap * 2, in: false });
    out.push({ n: black++, x: mid + (hx + kx) * gap, y: mid + (hy + ky) * gap, in: false });
  });
  return out.sort((a, b) => a.n - b.n);
}

/** Whether a disc of radius `rad` fits at (x, y) without touching another. */
export function isFree(discs: readonly Disc[], x: number, y: number, rad: number) {
  return discs.every((d) => {
    if (d.in || d.n === 0) return true;
    const reach = rad + MAN_R;
    return (d.x - x) * (d.x - x) + (d.y - y) * (d.y - y) >= reach * reach;
  });
}

/** The free spot nearest the centre, for a man that goes back on the board. */
export function centreSpot(discs: readonly Disc[]): { x: number; y: number } {
  const mid = BOARD / 2;
  for (let ring = 0; ring <= 60; ring++) {
    const dist = ring * 0.75;
    for (let i = 0; i < 6; i++) {
      const [ax, ay] = HEX[i];
      const [bx, by] = HEX[(i + 1) % 6];
      for (const [hx, hy] of [
        [ax, ay],
        [(ax + bx) / 2, (ay + by) / 2],
      ]) {
        const x = mid + hx * dist;
        const y = mid + hy * dist;
        if (isFree(discs, x, y, MAN_R)) return { x, y };
      }
    }
  }
  return { x: mid, y: mid };
}

/** Sides of the board: 0 bottom, 1 right, 2 top, 3 left. */
export type Side = 0 | 1 | 2 | 3;

/** Where the striker sits, `pos` along the baseline from that player's left to their right. */
export function strikerAt(side: Side, pos: number): { x: number; y: number } {
  switch (side) {
    case 0:
      return { x: pos, y: BOARD - BASE };
    case 1:
      return { x: BOARD - BASE, y: BOARD - pos };
    case 2:
      return { x: BOARD - pos, y: BASE };
    case 3:
      return { x: BASE, y: pos };
  }
}

/** The direction each side shoots towards. */
export const FORWARD: readonly (readonly [number, number])[] = [
  [0, -1],
  [-1, 0],
  [0, 1],
  [1, 0],
];

export interface AimGuide {
  /** The striker's centre when it first touches something. */
  gx: number;
  gy: number;
  /** The man it hits and the way that man goes, or null for the frame. */
  man: { n: number; x: number; y: number; dx: number; dy: number } | null;
}

export function aimGuide(discs: readonly Disc[], from: { x: number; y: number }, dx: number, dy: number): AimGuide | null {
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len === 0) return null;
  const ux = dx / len;
  const uy = dy / len;
  const reach = STRIKER_R + MAN_R;
  let best = Infinity;
  let hit: Disc | null = null;
  for (const d of discs) {
    if (d.in || d.n === 0) continue;
    const ox = d.x - from.x;
    const oy = d.y - from.y;
    const along = ox * ux + oy * uy;
    if (along <= 0) continue;
    const perp2 = ox * ox + oy * oy - along * along;
    if (perp2 >= reach * reach) continue;
    const t = along - Math.sqrt(reach * reach - perp2);
    if (t < best) {
      best = t;
      hit = d;
    }
  }
  let wall = Infinity;
  if (ux > 0) wall = Math.min(wall, (BOARD - STRIKER_R - from.x) / ux);
  if (ux < 0) wall = Math.min(wall, (STRIKER_R - from.x) / ux);
  if (uy > 0) wall = Math.min(wall, (BOARD - STRIKER_R - from.y) / uy);
  if (uy < 0) wall = Math.min(wall, (STRIKER_R - from.y) / uy);
  const t = Math.max(0, Math.min(best, wall));
  const gx = from.x + ux * t;
  const gy = from.y + uy * t;
  if (!hit || wall < best) return { gx, gy, man: null };
  return { gx, gy, man: { n: hit.n, x: hit.x, y: hit.y, dx: (hit.x - gx) / reach, dy: (hit.y - gy) / reach } };
}

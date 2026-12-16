/**
 * 8-Ball Pool physics: a top-down 2D table, plain TypeScript.
 *
 * Deterministic on every device and on the room server: a fixed time step and
 * only + - * / and Math.sqrt (all exactly rounded in IEEE 754), never
 * Math.sin, Math.cos, Math.exp or Math.hypot, whose results may differ
 * between JavaScript engines. So a shot simulated on a phone ends exactly as
 * it does on the server, and the board can replay a shot from its inputs.
 *
 * Straight shots only (no spin).
 *
 * Units: the cloth (inside the cushion noses) is 200 × 100; x grows to the
 * right, y grows down. Speeds are units per second.
 */

export const TABLE_W = 200;
export const TABLE_H = 100;
export const BALL_R = 2.6;
/** The "kitchen": the cue ball is placed at x ≤ HEAD_X for the break. */
export const HEAD_X = 50;
export const FOOT_X = 150;
export const MID_Y = TABLE_H / 2;

/**
 * One step is 1/180 s. While a ball moves fast (a break), a step is split into
 * up to 4 smaller ones so no ball moves more than SUB_MOVE units at a time and
 * none can pass through another.
 */
export const STEP = 1 / 180;
/** A full-power shot, about the speed of a real break. */
export const MAX_SPEED = 760;
const SUB_MOVE = 1.8;
const MAX_SUB = 4;
const MIN_SPEED = 14;
/** Rolling slow-down (units/s²) plus a little drag proportional to speed. */
const DECEL = 48;
const DRAG = 0.10;
const STOP_SPEED = 1.2;
const BALL_E = 0.95;
const RAIL_E = 0.76;
/** Share of the hit the cue ball keeps going forward with (natural roll). */
const ROLL_ON = 0.18;
const MAX_STEPS = 180 * 25;

export interface Pocket {
  x: number;
  y: number;
  r: number;
}

/** 0 top left, 1 top middle, 2 top right, 3 bottom left, 4 bottom middle, 5 bottom right. */
export const POCKETS: readonly Pocket[] = [
  { x: -1.4, y: -1.4, r: 5.6 },
  { x: TABLE_W / 2, y: -3.4, r: 4.8 },
  { x: TABLE_W + 1.4, y: -1.4, r: 5.6 },
  { x: -1.4, y: TABLE_H + 1.4, r: 5.6 },
  { x: TABLE_W / 2, y: TABLE_H + 3.4, r: 4.8 },
  { x: TABLE_W + 1.4, y: TABLE_H + 1.4, r: 5.6 },
];

export const POCKET_NAMES = [
  "top left",
  "top middle",
  "top right",
  "bottom left",
  "bottom middle",
  "bottom right",
] as const;

/** Cushions as line segments: the long noses, then the pocket jaws. */
type Seg = readonly [number, number, number, number];
const C = 7; // corner pocket gap along each rail
const S = 5.4; // half the side pocket gap
const W = TABLE_W;
const H = TABLE_H;
export const CUSHIONS: readonly Seg[] = [
  // noses
  [C, 0, W / 2 - S, 0],
  [W / 2 + S, 0, W - C, 0],
  [C, H, W / 2 - S, H],
  [W / 2 + S, H, W - C, H],
  [0, C, 0, H - C],
  [W, C, W, H - C],
  // corner jaws
  [C, 0, 2.6, -6],
  [0, C, -6, 2.6],
  [W - C, 0, W - 2.6, -6],
  [W, C, W + 6, 2.6],
  [C, H, 2.6, H + 6],
  [0, H - C, -6, H - 2.6],
  [W - C, H, W - 2.6, H + 6],
  [W, H - C, W + 6, H - 2.6],
  // side jaws
  [W / 2 - S, 0, W / 2 - S + 1.4, -6.5],
  [W / 2 + S, 0, W / 2 + S - 1.4, -6.5],
  [W / 2 - S, H, W / 2 - S + 1.4, H + 6.5],
  [W / 2 + S, H, W / 2 + S - 1.4, H + 6.5],
];

/** A ball on the table. n: 0 is the cue ball, 1–7 solids, 8 the black, 9–15 stripes. */
export interface Ball {
  n: number;
  x: number;
  y: number;
  /** Index into POCKETS once potted, else null. */
  pocket: number | null;
}

/** What the cue does: a straight shot in a direction (any length) with power 0–1. */
export interface Strike {
  dx: number;
  dy: number;
  power: number;
}

export interface SimEvent {
  step: number;
  kind: "ball" | "rail" | "pot";
  /** Impact speed (pots: the ball's speed), for sound volume. */
  speed: number;
  n: number;
}

export interface SimResult {
  balls: Ball[];
  /** Balls potted, in order. */
  potted: { n: number; pocket: number }[];
  /** The first ball the cue ball touched, or null. */
  firstHit: number | null;
  /** Whether any ball touched a cushion after the cue ball's first contact. */
  railAfterHit: boolean;
  steps: number;
  events: SimEvent[];
  /** Positions every `every` steps: frames[k][i] = [x, y] of balls[i] (NaN once potted). */
  frames?: Float64Array[];
}

/** Power to speed, with a curve so soft and medium shots stay easy to judge. */
export function shotSpeed(power: number) {
  const p = Math.min(1, Math.max(0, power));
  return MIN_SPEED + (MAX_SPEED - MIN_SPEED) * p * Math.sqrt(p);
}

export function shotMs(steps: number) {
  return Math.round(steps * STEP * 1000);
}

/**
 * Run one shot until every ball stops. `record` keeps positions every that
 * many steps, for drawing the shot.
 */
export function simulate(
  start: readonly Ball[],
  strike: Strike,
  record = 0,
): SimResult {
  const n = start.length;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const vx = new Float64Array(n);
  const vy = new Float64Array(n);
  const live = new Uint8Array(n);
  const pocketOf: (number | null)[] = start.map((b) => b.pocket);
  let cue = -1;
  for (let i = 0; i < n; i++) {
    x[i] = start[i].x;
    y[i] = start[i].y;
    live[i] = start[i].pocket === null ? 1 : 0;
    if (start[i].n === 0) cue = i;
  }
  const events: SimEvent[] = [];
  const potted: { n: number; pocket: number }[] = [];
  const frames: Float64Array[] = [];
  let firstHit: number | null = null;
  let railAfterHit = false;

  // The strike.
  const len = Math.sqrt(strike.dx * strike.dx + strike.dy * strike.dy);
  const ux = len > 0 ? strike.dx / len : 1;
  const uy = len > 0 ? strike.dy / len : 0;
  const speed0 = shotSpeed(strike.power);
  if (cue >= 0 && live[cue]) {
    vx[cue] = ux * speed0;
    vy[cue] = uy * speed0;
  }

  const snap = () => {
    const f = new Float64Array(n * 2);
    for (let i = 0; i < n; i++) {
      f[i * 2] = live[i] ? x[i] : NaN;
      f[i * 2 + 1] = live[i] ? y[i] : NaN;
    }
    frames.push(f);
  };
  if (record) snap();

  const R2 = BALL_R * 2;
  let step = 0;
  for (; step < MAX_STEPS; step++) {
    let moving = false;
    let fastest = 0;
    for (let i = 0; i < n; i++) {
      if (!live[i]) continue;
      const sp2 = vx[i] * vx[i] + vy[i] * vy[i];
      if (sp2 > fastest) fastest = sp2;
    }
    let subs = Math.ceil((Math.sqrt(fastest) * STEP) / SUB_MOVE);
    subs = subs < 1 ? 1 : subs > MAX_SUB ? MAX_SUB : subs;
    const dt = STEP / subs;
    for (let sub = 0; sub < subs; sub++) {
      // Move and slow down.
      for (let i = 0; i < n; i++) {
        if (!live[i]) continue;
        const sp2 = vx[i] * vx[i] + vy[i] * vy[i];
        if (sp2 === 0) continue;
        const sp = Math.sqrt(sp2);
        let next = sp - (DECEL + DRAG * sp) * dt;
        if (next < STOP_SPEED) next = 0;
        const k = next / sp;
        vx[i] *= k;
        vy[i] *= k;
        x[i] += vx[i] * dt;
        y[i] += vy[i] * dt;
        if (next > 0) moving = true;
      }

      // Ball against ball, in a fixed order.
      for (let i = 0; i < n; i++) {
        if (!live[i]) continue;
        for (let j = i + 1; j < n; j++) {
          if (
            !live[j] ||
            (vx[i] === 0 && vy[i] === 0 && vx[j] === 0 && vy[j] === 0)
          )
            continue;
          const ex = x[j] - x[i];
          const ey = y[j] - y[i];
          const d2 = ex * ex + ey * ey;
          if (d2 >= R2 * R2 || d2 === 0) continue;
          const d = Math.sqrt(d2);
          const nx = ex / d;
          const ny = ey / d;
          // Separate the overlap.
          const push = (R2 - d) / 2;
          x[i] -= nx * push;
          y[i] -= ny * push;
          x[j] += nx * push;
          y[j] += ny * push;
          const vn = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny;
          if (vn <= 0) continue;
          const imp = (vn * (1 + BALL_E)) / 2;
          const cueHit = (i === cue || j === cue) && firstHit === null;
          vx[i] -= imp * nx;
          vy[i] -= imp * ny;
          vx[j] += imp * nx;
          vy[j] += imp * ny;
          if (cueHit) {
            firstHit = start[i === cue ? j : i].n;
            // A rolling cue ball keeps a little forward speed after a full hit.
            vx[cue] += ux * imp * ROLL_ON;
            vy[cue] += uy * imp * ROLL_ON;
          }
          events.push({ step, kind: "ball", speed: vn, n: start[j].n });
          moving = true;
        }
      }

      // Cushions (only a ball near the edge can touch one).
      for (let i = 0; i < n; i++) {
        if (!live[i] || nearEdge(x[i], y[i]) === false) continue;
        for (const [ax, ay, bx, by] of CUSHIONS) {
          const sx = bx - ax;
          const sy = by - ay;
          let t = ((x[i] - ax) * sx + (y[i] - ay) * sy) / (sx * sx + sy * sy);
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const qx = ax + sx * t;
          const qy = ay + sy * t;
          const ex = x[i] - qx;
          const ey = y[i] - qy;
          const d2 = ex * ex + ey * ey;
          if (d2 >= BALL_R * BALL_R || d2 === 0) continue;
          const d = Math.sqrt(d2);
          const nx = ex / d;
          const ny = ey / d;
          x[i] = qx + nx * BALL_R;
          y[i] = qy + ny * BALL_R;
          const vn = vx[i] * nx + vy[i] * ny;
          if (vn >= 0) continue;
          // Bounce: lose some speed across the cushion and a little along it.
          const tx = -ny;
          const ty = nx;
          let vt = vx[i] * tx + vy[i] * ty;
          vt *= 0.94;
          const out = -vn * RAIL_E;
          vx[i] = tx * vt + nx * out;
          vy[i] = ty * vt + ny * out;
          if (firstHit !== null) railAfterHit = true;
          events.push({ step, kind: "rail", speed: -vn, n: start[i].n });
          moving = true;
        }
      }

      // Pockets.
      for (let i = 0; i < n; i++) {
        if (!live[i] || nearEdge(x[i], y[i]) === false) continue;
        let hit = -1;
        for (let p = 0; p < POCKETS.length; p++) {
          const ex = x[i] - POCKETS[p].x;
          const ey = y[i] - POCKETS[p].y;
          if (ex * ex + ey * ey < POCKETS[p].r * POCKETS[p].r) {
            hit = p;
            break;
          }
        }
        // Safety: a ball that somehow left the table drops in the nearest pocket.
        if (hit < 0 && (x[i] < -7 || x[i] > W + 7 || y[i] < -7 || y[i] > H + 7))
          hit = nearestPocket(x[i], y[i]);
        if (hit < 0) continue;
        live[i] = 0;
        pocketOf[i] = hit;
        const sp = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
        vx[i] = 0;
        vy[i] = 0;
        potted.push({ n: start[i].n, pocket: hit });
        events.push({ step, kind: "pot", speed: sp, n: start[i].n });
      }
    }

    if (record && step % record === 0) snap();
    if (!moving) break;
  }
  if (record) snap();

  const balls: Ball[] = start.map((b, i) => ({
    n: b.n,
    x: live[i] ? x[i] : b.x,
    y: live[i] ? y[i] : b.y,
    pocket: pocketOf[i],
  }));
  return {
    balls,
    potted,
    firstHit,
    railAfterHit,
    steps: step + 1,
    events,
    frames: record ? frames : undefined,
  };
}

/** A ball fully inside the cloth can't touch a cushion or reach a pocket. */
function nearEdge(px: number, py: number) {
  return px < BALL_R || px > W - BALL_R || py < BALL_R || py > H - BALL_R;
}

export function nearestPocket(px: number, py: number) {
  let best = 0;
  let bestD = Infinity;
  for (let p = 0; p < POCKETS.length; p++) {
    const ex = px - POCKETS[p].x;
    const ey = py - POCKETS[p].y;
    const d = ex * ex + ey * ey;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** The racked triangle: apex on the foot spot, 8 in the middle, a solid and a stripe in the back corners. */
export function rack(): Ball[] {
  // Rows from the apex; order chosen so the back corners differ and the 8 sits in the centre.
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
  const balls: Ball[] = [{ n: 0, x: HEAD_X - 15, y: MID_Y, pocket: null }];
  const dx = BALL_R * Math.sqrt(3) + 0.02;
  let k = 0;
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i <= row; i++) {
      balls.push({
        n: order[k++],
        x: FOOT_X + row * dx,
        y: MID_Y + (i - row / 2) * (BALL_R * 2 + 0.02),
        pocket: null,
      });
    }
  }
  return balls;
}

/** Whether the cue ball may be placed at (px, py). */
export function canPlaceCue(
  balls: readonly Ball[],
  px: number,
  py: number,
  kitchen: boolean,
) {
  if (!Number.isFinite(px) || !Number.isFinite(py)) return false;
  if (
    px < BALL_R ||
    px > TABLE_W - BALL_R ||
    py < BALL_R ||
    py > TABLE_H - BALL_R
  )
    return false;
  if (kitchen && px > HEAD_X) return false;
  const min = BALL_R * 2;
  return balls.every(
    (b) =>
      b.n === 0 ||
      b.pocket !== null ||
      (b.x - px) * (b.x - px) + (b.y - py) * (b.y - py) >= min * min,
  );
}

export interface AimGuide {
  /** Where the cue ball's centre is when it first touches something. */
  gx: number;
  gy: number;
  /** The ball it hits (n), or null for a cushion. */
  ball: number | null;
  /** The object ball's direction after the hit (unit), when a ball is hit. */
  obj?: { x: number; y: number; dx: number; dy: number };
  /** The cue ball's direction after the hit (unit), when a ball is hit. */
  cue?: { dx: number; dy: number };
}

/** The aim line: where the cue ball first touches a ball or the cushion line. */
export function aimGuide(
  balls: readonly Ball[],
  dx: number,
  dy: number,
): AimGuide | null {
  const cue = balls.find((b) => b.n === 0 && b.pocket === null);
  const len = Math.sqrt(dx * dx + dy * dy);
  if (!cue || len === 0) return null;
  const ux = dx / len;
  const uy = dy / len;
  let best = Infinity;
  let hit: Ball | null = null;
  const R2 = BALL_R * 2;
  for (const b of balls) {
    if (b.n === 0 || b.pocket !== null) continue;
    const ox = b.x - cue.x;
    const oy = b.y - cue.y;
    const along = ox * ux + oy * uy;
    if (along <= 0) continue;
    const perp2 = ox * ox + oy * oy - along * along;
    if (perp2 >= R2 * R2) continue;
    const t = along - Math.sqrt(R2 * R2 - perp2);
    if (t < best) {
      best = t;
      hit = b;
    }
  }
  // The cushion line, BALL_R in from each nose.
  let wall = Infinity;
  if (ux > 0) wall = Math.min(wall, (TABLE_W - BALL_R - cue.x) / ux);
  if (ux < 0) wall = Math.min(wall, (BALL_R - cue.x) / ux);
  if (uy > 0) wall = Math.min(wall, (TABLE_H - BALL_R - cue.y) / uy);
  if (uy < 0) wall = Math.min(wall, (BALL_R - cue.y) / uy);
  if (!hit || wall < best) {
    const t = Math.max(0, wall);
    return { gx: cue.x + ux * t, gy: cue.y + uy * t, ball: null };
  }
  const gx = cue.x + ux * best;
  const gy = cue.y + uy * best;
  const nx = (hit.x - gx) / R2;
  const ny = (hit.y - gy) / R2;
  const dot = ux * nx + uy * ny;
  let cx = ux - dot * nx;
  let cy = uy - dot * ny;
  const cl = Math.sqrt(cx * cx + cy * cy);
  if (cl > 1e-6) {
    cx /= cl;
    cy /= cl;
  } else {
    cx = 0;
    cy = 0;
  }
  return {
    gx,
    gy,
    ball: hit.n,
    obj: { x: hit.x, y: hit.y, dx: nx, dy: ny },
    cue: { dx: cx, dy: cy },
  };
}

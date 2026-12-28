/**
 * Panda Bowl physics: a ten-pin lane seen from above, plain TypeScript.
 *
 * Deterministic on every device and on the room server, like pool: a fixed
 * time step and only + - * / and Math.sqrt, so a roll replayed from its
 * inputs ends exactly the same.
 *
 * Units are centimetres and seconds. x runs across the lane (0 in the
 * middle, positive to the bowler's right), y runs from the foul line (0) to
 * the pins. A pin is down once it has been knocked hard enough to move.
 */

export const LANE_HALF = 53;
export const GUTTER = 12;
export const HEAD_Y = 1829;
export const PIT_Y = HEAD_Y + 110;
export const BALL_R = 10.9;
export const PIN_R = 6;
/** Where the ball may be released from (cm either side of the middle). */
export const START_MAX = 40;

export const STEP = 1 / 150;
const MAX_STEPS = 150 * 6;
const MIN_SPEED = 450;
const MAX_SPEED = 950;
/** Sideways push from the curve, at full curve, in cm/s². */
const HOOK = 160;
/** The front of the lane is oiled: the ball only starts to curve after this. */
const DRY_FROM = 900;
const BALL_M = 4;
const PIN_M = 1;
const PIN_E = 0.55;
const BALL_SLOW = 40;
const PIN_SLOW = 260;
/** A pin hit faster than this falls. */
const KNOCK = 35;

export interface Pin {
  /** 1–10, numbered the usual way (1 at the front, 7–10 at the back). */
  n: number;
  x: number;
  y: number;
}

export interface Roll {
  /** Release point across the lane, −START_MAX..START_MAX. */
  x: number;
  /** Direction (any length; dy must point down the lane). */
  dx: number;
  dy: number;
  /** 0–1 */
  power: number;
  /** −1 (curves left) to 1 (curves right). */
  hook: number;
}

export interface BowlEvent {
  step: number;
  kind: "pin" | "gutter" | "fall";
  x: number;
  y: number;
  speed: number;
}

export interface RollResult {
  /** Pins still standing, where they stand now. */
  standing: Pin[];
  knocked: number[];
  gutter: boolean;
  steps: number;
  events: BowlEvent[];
  /** frames[k] = ball x, y, then for each start pin: x, y, fallen (1/0), heading x, heading y. */
  frames?: Float64Array[];
}

const ROW = 26.4;
const SPACE = 15.25;
/** The full rack. */
export function rack(): Pin[] {
  const out: Pin[] = [];
  let n = 1;
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i <= row; i++) out.push({ n: n++, x: (i - row / 2) * SPACE * 2, y: HEAD_Y + row * ROW });
  }
  return out;
}

export const rollSpeed = (power: number) => MIN_SPEED + (MAX_SPEED - MIN_SPEED) * Math.min(1, Math.max(0, power));
export const rollMs = (steps: number) => Math.round(steps * STEP * 1000);

/** Roll the ball at these pins until everything stops. `record` keeps a frame every that many steps. */
export function roll(pins: readonly Pin[], r: Roll, record = 0): RollResult {
  const n = pins.length;
  const px = new Float64Array(n);
  const py = new Float64Array(n);
  const vx = new Float64Array(n);
  const vy = new Float64Array(n);
  const down = new Uint8Array(n);
  const gone = new Uint8Array(n);
  pins.forEach((p, i) => {
    px[i] = p.x;
    py[i] = p.y;
  });
  let bx = Math.min(START_MAX, Math.max(-START_MAX, r.x));
  let by = 0;
  const len = Math.sqrt(r.dx * r.dx + r.dy * r.dy) || 1;
  const speed = rollSpeed(r.power);
  let bvx = (r.dx / len) * speed;
  let bvy = (r.dy / len) * speed;
  let gutter = false;
  let ballOut = false;
  const events: BowlEvent[] = [];
  const frames: Float64Array[] = [];
  const heading = new Float64Array(n * 2);
  const snap = () => {
    const f = new Float64Array(2 + n * 5);
    f[0] = ballOut ? NaN : bx;
    f[1] = by;
    for (let i = 0; i < n; i++) {
      f[2 + i * 5] = gone[i] ? NaN : px[i];
      f[3 + i * 5] = py[i];
      f[4 + i * 5] = down[i];
      f[5 + i * 5] = heading[i * 2];
      f[6 + i * 5] = heading[i * 2 + 1];
    }
    frames.push(f);
  };
  if (record) snap();
  const fall = (i: number, sx: number, sy: number, step: number) => {
    if (down[i]) return;
    down[i] = 1;
    const l = Math.sqrt(sx * sx + sy * sy) || 1;
    heading[i * 2] = sx / l;
    heading[i * 2 + 1] = sy / l;
    events.push({ step, kind: "fall", x: px[i], y: py[i], speed: l });
  };

  let step = 0;
  for (; step < MAX_STEPS; step++) {
    let moving = false;
    // The ball.
    if (!ballOut) {
      const sp = Math.sqrt(bvx * bvx + bvy * bvy);
      if (sp > 0) {
        const next = Math.max(0, sp - BALL_SLOW * STEP);
        bvx *= next / sp;
        bvy *= next / sp;
      }
      if (!gutter && by > DRY_FROM && by < HEAD_Y) {
        const dry = (by - DRY_FROM) / (HEAD_Y - DRY_FROM);
        bvx += r.hook * HOOK * dry * STEP * (1 + dry);
      }
      bx += bvx * STEP;
      by += bvy * STEP;
      if (!gutter && (bx < -LANE_HALF || bx > LANE_HALF) && by < HEAD_Y - 40) {
        // Into the gutter: it rolls on to the pit without touching a pin.
        gutter = true;
        bx = bx < 0 ? -LANE_HALF - GUTTER / 2 : LANE_HALF + GUTTER / 2;
        bvx = 0;
        events.push({ step, kind: "gutter", x: bx, y: by, speed: bvy });
      }
      if (by > PIT_Y || bvy <= 0) ballOut = true;
      else moving = true;
    }

    // Pins slide and slow down.
    for (let i = 0; i < n; i++) {
      if (gone[i]) continue;
      const sp2 = vx[i] * vx[i] + vy[i] * vy[i];
      if (sp2 === 0) continue;
      const sp = Math.sqrt(sp2);
      const next = Math.max(0, sp - PIN_SLOW * STEP);
      vx[i] *= next / sp;
      vy[i] *= next / sp;
      px[i] += vx[i] * STEP;
      py[i] += vy[i] * STEP;
      if (next > 0) moving = true;
      if (py[i] > PIT_Y || px[i] < -LANE_HALF - 4 || px[i] > LANE_HALF + 4) {
        gone[i] = 1;
        down[i] = 1;
      }
    }

    // Ball against pins.
    if (!ballOut && !gutter) {
      for (let i = 0; i < n; i++) {
        if (gone[i]) continue;
        const ex = px[i] - bx;
        const ey = py[i] - by;
        const reach = BALL_R + PIN_R;
        const d2 = ex * ex + ey * ey;
        if (d2 >= reach * reach || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = ex / d;
        const ny = ey / d;
        px[i] = bx + nx * reach;
        py[i] = by + ny * reach;
        const vn = (bvx - vx[i]) * nx + (bvy - vy[i]) * ny;
        if (vn <= 0) continue;
        const imp = (vn * (1 + PIN_E) * BALL_M * PIN_M) / (BALL_M + PIN_M);
        bvx -= (imp / BALL_M) * nx;
        bvy -= (imp / BALL_M) * ny;
        vx[i] += (imp / PIN_M) * nx;
        vy[i] += (imp / PIN_M) * ny;
        events.push({ step, kind: "pin", x: px[i], y: py[i], speed: vn });
        if (vn > KNOCK) fall(i, vx[i], vy[i], step);
      }
    }

    // Pin against pin.
    for (let i = 0; i < n; i++) {
      if (gone[i]) continue;
      for (let j = i + 1; j < n; j++) {
        if (gone[j] || (vx[i] === 0 && vy[i] === 0 && vx[j] === 0 && vy[j] === 0)) continue;
        const ex = px[j] - px[i];
        const ey = py[j] - py[i];
        const reach = PIN_R * 2;
        const d2 = ex * ex + ey * ey;
        if (d2 >= reach * reach || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = ex / d;
        const ny = ey / d;
        const push = (reach - d) / 2;
        px[i] -= nx * push;
        py[i] -= ny * push;
        px[j] += nx * push;
        py[j] += ny * push;
        const vn = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny;
        if (vn <= 0) continue;
        const imp = (vn * (1 + PIN_E)) / 2;
        vx[i] -= imp * nx;
        vy[i] -= imp * ny;
        vx[j] += imp * nx;
        vy[j] += imp * ny;
        if (vn > KNOCK) {
          if (!down[j]) events.push({ step, kind: "pin", x: px[j], y: py[j], speed: vn });
          fall(j, vx[j], vy[j], step);
          fall(i, vx[i] || nx, vy[i] || ny, step);
        }
      }
    }

    if (record && (step + 1) % record === 0) snap();
    if (!moving) break;
  }
  if (record) snap();

  const standing: Pin[] = [];
  const knocked: number[] = [];
  pins.forEach((p, i) => {
    if (down[i]) knocked.push(p.n);
    else standing.push({ n: p.n, x: px[i], y: py[i] });
  });
  return { standing, knocked, gutter, steps: step + 1, events, frames: record ? frames : undefined };
}

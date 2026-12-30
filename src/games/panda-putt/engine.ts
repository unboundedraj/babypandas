/**
 * Panda Putt: top-down mini golf, nine holes. Pull back and let go to putt;
 * the ball rolls with friction, bounces off rails and bumpers, slows in sand,
 * drifts on slopes and goes back to where it was hit from if it lands in water
 * (one stroke added). A turning bamboo bar guards one green. The ball drops
 * if it reaches the cup slowly enough; too fast and it lips out.
 *
 * Plain TypeScript, fixed step, deterministic; course units (300 × 480).
 */
import { HOLES, type Hole } from "./holes";

export { HOLES };
export type { Hole };
export const STEP = 1 / 120;
export const BALL_R = 5;
export const CUP_R = 8;
export const MAX_POWER = 520;
export const MAX_STROKES = 9;
const REST = 0.72;
const ROLL = 0.55; // exponential slowing per second on grass
const DRAG = 26; // constant slowing (units/s²) on grass
const SAND = 4.2;
const SLOPE = 120;
const STOP = 5;
const CAPTURE = 210;

export type Vec = { x: number; y: number };

export type PuttEvent =
  | { type: "putt"; power: number }
  | { type: "wall"; speed: number }
  | { type: "bumper"; speed: number }
  | { type: "water" }
  | { type: "sand" }
  | { type: "lip" }
  | { type: "sink"; strokes: number; par: number }
  | { type: "stop" }
  | { type: "pickup"; strokes: number };

export interface State {
  hole: number;
  ball: Vec;
  vel: Vec;
  rolling: boolean;
  /** Where the last putt was hit from (for water). */
  from: Vec;
  strokes: number[];
  phase: "aim" | "rolling" | "sunk" | "done";
  /** Seconds on this hole (turns the windmill bar). */
  time: number;
  inSand: boolean;
  /** Set while a fast ball is over the cup, so the lip acts once a pass. */
  lipped: boolean;
  sinkT: number;
  events: PuttEvent[];
}

export function newGame(): State {
  const h = HOLES[0];
  return { hole: 0, ball: { ...h.tee }, vel: { x: 0, y: 0 }, rolling: false, from: { ...h.tee }, strokes: [0], phase: "aim", time: 0, inSand: false, lipped: false, sinkT: 0, events: [] };
}

export const totalStrokes = (s: State) => s.strokes.reduce((a, b) => a + b, 0);
export const parTotal = () => HOLES.reduce((a, h) => a + h.par, 0);
/** Holes finished so far (the current one counts once sunk). */
export const finished = (s: State) => s.hole + (s.phase === "sunk" || s.phase === "done" ? 1 : 0);
/** Strokes over (or under, negative) par on the finished holes. */
export const toPar = (s: State) => {
  let d = 0;
  for (let i = 0; i < finished(s); i++) d += s.strokes[i] - HOLES[i].par;
  return d;
};
export const parText = (d: number) => (d === 0 ? "Even" : d > 0 ? `+${d}` : `${d}`);

const inRect = (p: Vec, r: { x: number; y: number; w: number; h: number }) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/** The turning bar's two ends at a time. */
export function barEnds(h: Hole, t: number): [Vec, Vec] | null {
  if (!h.bar) return null;
  const a = h.bar.angle0 + t * h.bar.speed;
  const dx = (Math.cos(a) * h.bar.len) / 2;
  const dy = (Math.sin(a) * h.bar.len) / 2;
  return [
    { x: h.bar.x - dx, y: h.bar.y - dy },
    { x: h.bar.x + dx, y: h.bar.y + dy },
  ];
}

/** Every wall segment of a hole (the outline, inner walls, the bar). */
export function segments(h: Hole, t: number): [Vec, Vec][] {
  const out: [Vec, Vec][] = [];
  for (let i = 0; i < h.outline.length; i++) out.push([h.outline[i], h.outline[(i + 1) % h.outline.length]]);
  for (const w of h.walls) out.push([w[0], w[1]]);
  const bar = barEnds(h, t);
  if (bar) out.push(bar);
  return out;
}

export function putt(s: State, angle: number, power01: number) {
  if (s.phase !== "aim") return;
  const p = Math.max(0.04, Math.min(1, power01)) * MAX_POWER;
  s.vel = { x: Math.cos(angle) * p, y: Math.sin(angle) * p };
  s.from = { ...s.ball };
  s.strokes[s.hole]++;
  s.rolling = true;
  s.phase = "rolling";
  s.events.push({ type: "putt", power: power01 });
}

function collide(s: State, a: Vec, b: Vec, kind: "wall" | "bumper") {
  const ex = b.x - a.x;
  const ey = b.y - a.y;
  const len2 = ex * ex + ey * ey || 1;
  let t = ((s.ball.x - a.x) * ex + (s.ball.y - a.y) * ey) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = a.x + ex * t;
  const cy = a.y + ey * t;
  const dx = s.ball.x - cx;
  const dy = s.ball.y - cy;
  const d = Math.hypot(dx, dy);
  if (d >= BALL_R || d === 0) return;
  const nx = dx / d;
  const ny = dy / d;
  s.ball.x = cx + nx * BALL_R;
  s.ball.y = cy + ny * BALL_R;
  const vn = s.vel.x * nx + s.vel.y * ny;
  if (vn < 0) {
    s.vel.x -= (1 + REST) * vn * nx;
    s.vel.y -= (1 + REST) * vn * ny;
    if (-vn > 30) s.events.push({ type: kind, speed: -vn });
  }
}

export function step(s: State) {
  const h = HOLES[s.hole];
  s.time += STEP;
  if (s.phase === "sunk") {
    s.sinkT += STEP;
    return;
  }
  if (s.phase !== "rolling") return;
  // Slopes push, sand and grass slow.
  let sand = false;
  for (const z of h.sand) if (inRect(s.ball, z)) sand = true;
  if (sand && !s.inSand) s.events.push({ type: "sand" });
  s.inSand = sand;
  for (const z of h.slopes)
    if (inRect(s.ball, z)) {
      s.vel.x += z.dx * SLOPE * STEP;
      s.vel.y += z.dy * SLOPE * STEP;
    }
  const sp = Math.hypot(s.vel.x, s.vel.y);
  if (sp > 0) {
    const k = Math.exp(-(sand ? SAND : ROLL) * STEP);
    const drag = (sand ? DRAG * 4 : DRAG) * STEP;
    const ns = Math.max(0, sp * k - drag);
    s.vel.x *= ns / sp;
    s.vel.y *= ns / sp;
  }
  // Move in small pieces so a fast ball can't pass through a rail.
  const n = Math.max(1, Math.ceil((Math.hypot(s.vel.x, s.vel.y) * STEP) / (BALL_R * 0.6)));
  for (let i = 0; i < n; i++) {
    s.ball.x += (s.vel.x * STEP) / n;
    s.ball.y += (s.vel.y * STEP) / n;
    for (const [a, b] of segments(h, s.time)) collide(s, a, b, "wall");
    for (const c of h.bumpers) {
      const dx = s.ball.x - c.x;
      const dy = s.ball.y - c.y;
      const d = Math.hypot(dx, dy);
      const min = c.r + BALL_R;
      if (d < min && d > 0) {
        const nx = dx / d;
        const ny = dy / d;
        s.ball.x = c.x + nx * min;
        s.ball.y = c.y + ny * min;
        const vn = s.vel.x * nx + s.vel.y * ny;
        if (vn < 0) {
          // Bumpers are springy.
          s.vel.x -= 1.9 * vn * nx;
          s.vel.y -= 1.9 * vn * ny;
          s.events.push({ type: "bumper", speed: -vn });
        }
      }
    }
  }
  // Water: back to where the putt was hit from, one stroke added.
  for (const w of h.water)
    if (inRect(s.ball, w)) {
      s.events.push({ type: "water" });
      s.ball = { ...s.from };
      s.vel = { x: 0, y: 0 };
      s.strokes[s.hole]++;
      return settle(s);
    }
  // The cup.
  const dc = Math.hypot(s.ball.x - h.cup.x, s.ball.y - h.cup.y);
  const v = Math.hypot(s.vel.x, s.vel.y);
  if (dc < CUP_R) {
    if (v < CAPTURE) {
      s.ball = { ...h.cup };
      s.vel = { x: 0, y: 0 };
      s.phase = "sunk";
      s.sinkT = 0;
      s.rolling = false;
      s.events.push({ type: "sink", strokes: s.strokes[s.hole], par: h.par });
      return;
    }
    // Too fast: the lip turns it a little and slows it, once a pass.
    if (dc < CUP_R * 0.6 && !s.lipped) {
      s.lipped = true;
      const ang = 0.5 * (s.ball.x - h.cup.x > 0 ? 1 : -1);
      const c = Math.cos(ang);
      const sn = Math.sin(ang);
      s.vel = { x: (s.vel.x * c - s.vel.y * sn) * 0.85, y: (s.vel.x * sn + s.vel.y * c) * 0.85 };
      s.events.push({ type: "lip" });
    }
  } else s.lipped = false;
  if (dc >= CUP_R && dc < CUP_R * 2.2 && v < CAPTURE) {
    // Near the cup the green tilts gently in.
    s.vel.x += ((h.cup.x - s.ball.x) / dc) * 60 * STEP;
    s.vel.y += ((h.cup.y - s.ball.y) / dc) * 60 * STEP;
  }
  if (Math.hypot(s.vel.x, s.vel.y) < STOP && !h.slopes.some((z) => inRect(s.ball, z) && Math.hypot(z.dx, z.dy) > 0.6)) {
    s.vel = { x: 0, y: 0 };
    settle(s);
  }
}

/** The ball has stopped: aim again, or pick up after too many strokes. */
function settle(s: State) {
  s.rolling = false;
  if (s.strokes[s.hole] >= MAX_STROKES) {
    s.phase = "sunk";
    s.sinkT = 0;
    s.events.push({ type: "pickup", strokes: s.strokes[s.hole] });
    return;
  }
  s.phase = "aim";
  s.events.push({ type: "stop" });
}

/** On to the next hole (or done after the ninth). */
export function nextHole(s: State) {
  if (s.phase !== "sunk") return;
  if (s.hole >= HOLES.length - 1) {
    s.phase = "done";
    return;
  }
  s.hole++;
  const h = HOLES[s.hole];
  s.ball = { ...h.tee };
  s.from = { ...h.tee };
  s.vel = { x: 0, y: 0 };
  s.strokes.push(0);
  s.phase = "aim";
  s.time = 0;
  s.inSand = false;
  s.lipped = false;
}

/** Where a putt would go, for the aiming line (straight, no bounces). */
export function aimLength(power01: number) {
  return 30 + power01 * 140;
}

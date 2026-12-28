/**
 * Draws Panda Bowl's lane in perspective, as seen from behind the bowler:
 * the top-down physics positions are projected onto a narrowing lane, and
 * pins stand up (or lie down) at their projected spot. Canvas paths only.
 */
import { BALL_R, GUTTER, HEAD_Y, LANE_HALF, PIN_R, PIT_Y } from "./physics";

const TOKENS = ["bg-top", "bg-low", "lane", "lane-dark", "board", "gutter", "arrow", "deck", "pin", "pin-ink", "pin-band", "ball", "ball-2", "aim", "shadow"] as const;
export type BowlColors = Record<(typeof TOKENS)[number], string>;

export function readBowlColors(): BowlColors {
  const css = getComputedStyle(document.documentElement);
  return Object.fromEntries(TOKENS.map((t) => [t, css.getPropertyValue(`--bw-${t}`).trim() || "#888"])) as BowlColors;
}

/** How the lane maps to the canvas. */
export interface View {
  w: number;
  h: number;
}

/** Foreshortening: how much smaller things get with distance down the lane. */
const DEPTH = 1050;
/** Pins and the ball are drawn larger than life so they read at the far end. */
const BIG = 1.7;
export const scaleAt = (y: number) => 1 / (1 + Math.max(-150, y) / DEPTH);
const FAR = scaleAt(PIT_Y + 60);

/** A lane point (cm) at height `up` (cm) to canvas pixels. */
export function project(v: View, x: number, y: number, up = 0): [number, number, number] {
  const s = scaleAt(y);
  const cm = (v.w * 0.86) / ((LANE_HALF + GUTTER) * 2);
  const bottom = v.h * 0.93;
  const top = v.h * 0.1;
  const t = (1 - s) / (1 - FAR);
  return [v.w / 2 + x * cm * s, bottom - t * (bottom - top) - up * cm * s, cm * s];
}

type Ctx = CanvasRenderingContext2D;

function quad(ctx: Ctx, v: View, x1: number, x2: number, y1: number, y2: number) {
  const a = project(v, x1, y1);
  const b = project(v, x2, y1);
  const c = project(v, x2, y2);
  const d = project(v, x1, y2);
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.lineTo(c[0], c[1]);
  ctx.lineTo(d[0], d[1]);
  ctx.closePath();
}

export function drawLane(ctx: Ctx, v: View, c: BowlColors) {
  const bg = ctx.createLinearGradient(0, 0, 0, v.h);
  bg.addColorStop(0, c["bg-top"]);
  bg.addColorStop(1, c["bg-low"]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, v.w, v.h);
  const near = -150;
  const far = PIT_Y + 60;
  // Gutters, then the lane, the pin deck and the dark pit.
  ctx.fillStyle = c.gutter;
  quad(ctx, v, -LANE_HALF - GUTTER, LANE_HALF + GUTTER, near, far);
  ctx.fill();
  const lane = ctx.createLinearGradient(0, project(v, 0, far)[1], 0, v.h);
  lane.addColorStop(0, c["lane-dark"]);
  lane.addColorStop(1, c.lane);
  ctx.fillStyle = lane;
  quad(ctx, v, -LANE_HALF, LANE_HALF, near, HEAD_Y - 40);
  ctx.fill();
  ctx.fillStyle = c.deck;
  quad(ctx, v, -LANE_HALF, LANE_HALF, HEAD_Y - 40, PIT_Y - 20);
  ctx.fill();
  ctx.fillStyle = c.shadow;
  quad(ctx, v, -LANE_HALF - GUTTER, LANE_HALF + GUTTER, PIT_Y - 20, far);
  ctx.fill();
  // Boards.
  ctx.strokeStyle = c.board;
  ctx.lineWidth = 1;
  for (let k = -19; k <= 19; k += 2) {
    const x = (k / 20) * LANE_HALF;
    const a = project(v, x, near);
    const b = project(v, x, HEAD_Y - 40);
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Foul line, approach dots and the target arrows.
  ctx.strokeStyle = c.arrow;
  ctx.lineWidth = 2;
  const f1 = project(v, -LANE_HALF, 0);
  const f2 = project(v, LANE_HALF, 0);
  ctx.beginPath();
  ctx.moveTo(f1[0], f1[1]);
  ctx.lineTo(f2[0], f2[1]);
  ctx.stroke();
  ctx.fillStyle = c.arrow;
  for (let k = -3; k <= 3; k++) {
    const x = k * 13;
    const y = 460 + Math.abs(k) * 30;
    const [px, py, s] = project(v, x, y);
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(px, py - 12 * s);
    ctx.lineTo(px + 3.5 * s, py);
    ctx.lineTo(px - 3.5 * s, py);
    ctx.closePath();
    ctx.fill();
    const [dx, dy, ds] = project(v, x, 210);
    ctx.beginPath();
    ctx.arc(dx, dy, Math.max(1, 1.5 * ds), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

/** A panda pin, standing (tilt 0) or falling over (tilt 1) towards `heading`. */
export function drawPin(ctx: Ctx, v: View, c: BowlColors, x: number, y: number, tilt: number, hx: number, hy: number) {
  const [px, py, s] = project(v, x, y);
  const h = 38 * s * BIG;
  const w = PIN_R * 2 * s * BIG;
  ctx.save();
  // Shadow.
  ctx.fillStyle = c.shadow;
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.ellipse(px, py, w * 0.7, w * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.translate(px, py);
  // Falling: lean towards where it was hit (left/right on screen, or away from us).
  const side = Math.abs(hx) > 0.2 ? Math.sign(hx) : 0;
  ctx.rotate(side * tilt * 1.35);
  ctx.scale(1, 1 - (side === 0 ? tilt * 0.65 * (hy >= 0 ? 1 : -1) : 0));
  ctx.beginPath();
  ctx.moveTo(-w * 0.32, 0);
  ctx.bezierCurveTo(-w * 0.62, -h * 0.25, -w * 0.5, -h * 0.5, -w * 0.18, -h * 0.62);
  ctx.bezierCurveTo(-w * 0.22, -h * 0.78, -w * 0.42, -h * 0.92, 0, -h);
  ctx.bezierCurveTo(w * 0.42, -h * 0.92, w * 0.22, -h * 0.78, w * 0.18, -h * 0.62);
  ctx.bezierCurveTo(w * 0.5, -h * 0.5, w * 0.62, -h * 0.25, w * 0.32, 0);
  ctx.closePath();
  ctx.fillStyle = c.pin;
  ctx.fill();
  ctx.strokeStyle = c["pin-ink"];
  ctx.lineWidth = Math.max(0.6, w * 0.06);
  ctx.stroke();
  // Neck band, ears and a panda face.
  ctx.fillStyle = c["pin-band"];
  ctx.fillRect(-w * 0.2, -h * 0.66, w * 0.4, h * 0.05);
  ctx.fillStyle = c["pin-ink"];
  for (const k of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(k * w * 0.22, -h * 0.97, w * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(k * w * 0.1, -h * 0.84, w * 0.07, w * 0.09, k * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** The ball: a dark sphere with a white panda patch that turns as it rolls. */
export function drawBall(ctx: Ctx, v: View, c: BowlColors, x: number, y: number, spin: number) {
  const [px, py, s] = project(v, x, y, BALL_R * 1.25);
  const r = BALL_R * s * 1.25;
  ctx.save();
  ctx.fillStyle = c.shadow;
  ctx.globalAlpha = 0.4;
  ctx.beginPath();
  ctx.ellipse(px, py + r * 0.95, r * 0.95, r * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  const g = ctx.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.1, px, py, r);
  g.addColorStop(0, c["ball-2"]);
  g.addColorStop(1, c.ball);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.clip();
  // Finger holes, rolling round.
  ctx.fillStyle = c.shadow;
  const a = spin;
  const oy = Math.cos(a) * r * 0.45;
  if (Math.sin(a) > -0.2) {
    for (const k of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(px + k * r * 0.22, py - oy, r * 0.11, r * 0.11 * Math.max(0.2, Math.sin(a)), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Where the ball will go, as dots, until it reaches the pins. */
export function drawPath(ctx: Ctx, v: View, c: BowlColors, points: [number, number][]) {
  ctx.fillStyle = c.aim;
  points.forEach(([x, y], i) => {
    if (y > HEAD_Y - 30 || i % 2) return;
    const [px, py, s] = project(v, x, y);
    ctx.globalAlpha = 0.8 - (y / HEAD_Y) * 0.5;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(1, 1.6 * s), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

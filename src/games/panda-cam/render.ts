/**
 * Draws one Panda Cam frame: the camera picture (mirrored for the front
 * camera, with an optional colour tint), then the chosen panda filter on every
 * tracked face. Everything is drawn with canvas paths, no image files.
 */
import { type Particle, particleAlpha } from "./capture";
import type { FaceFrame, Point } from "./face";

export type FilterId = "panda" | "shades" | "bamboo" | "sleepy" | "hearts" | "none";
export type TintId = "natural" | "mono" | "warm" | "bamboo" | "blossom";

export const FILTERS: { id: FilterId; name: string }[] = [
  { id: "panda", name: "Panda" },
  { id: "shades", name: "Panda Shades" },
  { id: "bamboo", name: "Bamboo Crown" },
  { id: "sleepy", name: "Sleepy Panda" },
  { id: "hearts", name: "Hearts" },
  { id: "none", name: "No Filter" },
];

export const TINTS: { id: TintId; name: string }[] = [
  { id: "natural", name: "Natural" },
  { id: "mono", name: "Black & White" },
  { id: "warm", name: "Warm" },
  { id: "bamboo", name: "Bamboo" },
  { id: "blossom", name: "Blossom" },
];

export type CamColors = {
  black: string;
  white: string;
  inner: string;
  blush: string;
  heart: string;
  bamboo: string;
  bambooDark: string;
  leaf: string;
  cap: string;
  glint: string;
};

export function readCamColors(el: Element): CamColors {
  const css = getComputedStyle(el);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    black: v("--pc-black", "#17151a"),
    white: v("--pc-white", "#fbfaf7"),
    inner: v("--pc-inner", "#4a4450"),
    blush: v("--pc-blush", "#ff8fb8"),
    heart: v("--pc-heart", "#ff4f93"),
    bamboo: v("--pc-bamboo", "#5fb45a"),
    bambooDark: v("--pc-bamboo-dark", "#3d8a3f"),
    leaf: v("--pc-leaf", "#8bd66d"),
    cap: v("--pc-cap", "#3d7bff"),
    glint: v("--pc-glint", "#ffffff"),
  };
}

const TINT_FILTERS: Partial<Record<TintId, string>> = {
  mono: "grayscale(1) contrast(1.12) brightness(1.04)",
  warm: "sepia(0.22) saturate(1.25) brightness(1.03)",
};

export type Scene = {
  w: number;
  h: number;
  mirror: boolean;
  tint: TintId;
  filter: FilterId;
  faces: FaceFrame[];
  particles: Particle[];
  colors: CamColors;
  /** Draw still versions of anything that would float about. */
  still: boolean;
};

export function drawScene(ctx: CanvasRenderingContext2D, video: CanvasImageSource, s: Scene): void {
  ctx.save();
  ctx.clearRect(0, 0, s.w, s.h);
  const f = TINT_FILTERS[s.tint];
  if (f) ctx.filter = f;
  if (s.mirror) {
    ctx.translate(s.w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, s.w, s.h);
  ctx.restore();
  if (s.tint === "bamboo" || s.tint === "blossom") {
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = s.tint === "bamboo" ? s.colors.leaf : s.colors.blush;
    ctx.fillRect(0, 0, s.w, s.h);
    ctx.restore();
  }
  for (const face of s.faces) drawFilter(ctx, face, s);
  drawParticles(ctx, s);
}

/** Converts a canvas point into the face's own frame (x along the eyes, y down the face). */
function local(f: FaceFrame, p: Point): Point {
  const dx = p.x - f.center.x;
  const dy = p.y - f.center.y;
  return { x: dx * f.right.x + dy * f.right.y, y: -(dx * f.up.x + dy * f.up.y) };
}

function drawFilter(ctx: CanvasRenderingContext2D, f: FaceFrame, s: Scene): void {
  if (s.filter === "none") return;
  const c = s.colors;
  const w = f.width;
  const top = local(f, f.top);
  ctx.save();
  ctx.translate(f.center.x, f.center.y);
  ctx.rotate(f.angle);
  switch (s.filter) {
    case "panda":
      ears(ctx, w, top.y, c);
      patches(ctx, f, c);
      nose(ctx, f, c);
      blush(ctx, f, c);
      break;
    case "shades":
      ears(ctx, w, top.y, c);
      shades(ctx, f, c);
      nose(ctx, f, c);
      break;
    case "bamboo":
      ears(ctx, w, top.y, c);
      crown(ctx, w, top.y, c);
      blush(ctx, f, c);
      break;
    case "sleepy":
      patches(ctx, f, c);
      nose(ctx, f, c);
      nightcap(ctx, w, top.y, c);
      if (s.still) stillMarks(ctx, w, top.y, "z", c);
      break;
    case "hearts":
      ears(ctx, w, top.y, c);
      blush(ctx, f, c);
      nose(ctx, f, c);
      if (s.still) stillMarks(ctx, w, top.y, "heart", c);
      break;
  }
  ctx.restore();
}

function ears(ctx: CanvasRenderingContext2D, w: number, topY: number, c: CamColors) {
  for (const side of [-1, 1]) {
    const x = side * w * 0.42;
    const y = topY - w * 0.13;
    ctx.beginPath();
    ctx.arc(x, y, w * 0.19, 0, Math.PI * 2);
    ctx.fillStyle = c.black;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + side * w * 0.012, y + w * 0.018, w * 0.095, 0, Math.PI * 2);
    ctx.fillStyle = c.inner;
    ctx.fill();
  }
}

/** Black patches around both eyes, with the eyes themselves cut out so they still show. */
function patches(ctx: CanvasRenderingContext2D, f: FaceFrame, c: CamColors) {
  const w = f.width;
  ctx.save();
  ctx.globalAlpha = 0.86;
  ctx.fillStyle = c.black;
  f.eyes.forEach((eye, i) => {
    const side = i === 0 ? -1 : 1;
    const ec = local(f, eye.center);
    ctx.beginPath();
    ctx.ellipse(ec.x + side * w * 0.025, ec.y + w * 0.03, w * 0.16, w * 0.115, side * 0.45, 0, Math.PI * 2);
    // Cut the eye out, a little larger than the eyelids.
    const outline = eye.outline.map((p) => local(f, p));
    outline.forEach((p, j) => {
      const x = ec.x + (p.x - ec.x) * 1.3;
      const y = ec.y + (p.y - ec.y) * 1.6;
      if (j === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill("evenodd");
  });
  ctx.restore();
}

function nose(ctx: CanvasRenderingContext2D, f: FaceFrame, c: CamColors) {
  const w = f.width;
  const n = local(f, f.nose);
  const nw = w * 0.095;
  const nh = w * 0.062;
  ctx.beginPath();
  ctx.moveTo(n.x - nw, n.y - nh * 0.6);
  ctx.quadraticCurveTo(n.x, n.y - nh * 1.1, n.x + nw, n.y - nh * 0.6);
  ctx.quadraticCurveTo(n.x + nw * 0.6, n.y + nh, n.x, n.y + nh);
  ctx.quadraticCurveTo(n.x - nw * 0.6, n.y + nh, n.x - nw, n.y - nh * 0.6);
  ctx.fillStyle = c.black;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(n.x - nw * 0.35, n.y - nh * 0.45, nw * 0.22, nh * 0.18, -0.3, 0, Math.PI * 2);
  ctx.fillStyle = c.glint;
  ctx.globalAlpha = 0.7;
  ctx.fill();
  ctx.globalAlpha = 1;
}

function blush(ctx: CanvasRenderingContext2D, f: FaceFrame, c: CamColors) {
  const w = f.width;
  ctx.save();
  ctx.globalAlpha = 0.42;
  ctx.fillStyle = c.blush;
  for (const cheek of f.cheeks) {
    const p = local(f, cheek);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, w * 0.085, w * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function shades(ctx: CanvasRenderingContext2D, f: FaceFrame, c: CamColors) {
  const w = f.width;
  const r = w * 0.15;
  const [a, b] = f.eyes.map((e) => local(f, e.center));
  ctx.save();
  // Bridge.
  ctx.beginPath();
  ctx.moveTo(a.x + r * 0.9, a.y - r * 0.15);
  ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - r * 0.45, b.x - r * 0.9, b.y - r * 0.15);
  ctx.strokeStyle = c.black;
  ctx.lineWidth = w * 0.03;
  ctx.lineCap = "round";
  ctx.stroke();
  for (const [i, e] of [a, b].entries()) {
    const side = i === 0 ? -1 : 1;
    // Little ears on the outer top of each lens.
    ctx.beginPath();
    ctx.arc(e.x + side * r * 0.72, e.y - r * 0.82, r * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = c.black;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
    ctx.fillStyle = c.black;
    ctx.globalAlpha = 0.55;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = w * 0.035;
    ctx.strokeStyle = c.black;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(e.x, e.y, r * 0.68, Math.PI * 1.1, Math.PI * 1.45);
    ctx.strokeStyle = c.glint;
    ctx.lineWidth = w * 0.018;
    ctx.globalAlpha = 0.85;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function crown(ctx: CanvasRenderingContext2D, w: number, topY: number, c: CamColors) {
  const base = topY - w * 0.08;
  const stalks = [-0.24, -0.12, 0, 0.12, 0.24];
  stalks.forEach((t, i) => {
    const h = w * (i === 2 ? 0.5 : i % 2 ? 0.42 : 0.34);
    ctx.save();
    ctx.translate(t * w, base + Math.abs(t) * w * 0.18);
    ctx.rotate(t * 0.9);
    const sw = w * 0.062;
    ctx.fillStyle = c.bamboo;
    ctx.strokeStyle = c.bambooDark;
    ctx.lineWidth = w * 0.008;
    ctx.beginPath();
    ctx.roundRect(-sw / 2, -h, sw, h, sw * 0.35);
    ctx.fill();
    ctx.stroke();
    for (const k of [0.33, 0.66]) {
      ctx.beginPath();
      ctx.moveTo(-sw / 2, -h * k);
      ctx.lineTo(sw / 2, -h * k);
      ctx.lineWidth = w * 0.012;
      ctx.stroke();
    }
    // A leaf from the top joint.
    ctx.beginPath();
    ctx.ellipse(sw * 1.1, -h * 0.7, w * 0.085, w * 0.028, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = c.leaf;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-sw * 1.0, -h * 0.4, w * 0.07, w * 0.024, 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
  // A band holding the stalks.
  ctx.beginPath();
  ctx.ellipse(0, base + w * 0.02, w * 0.36, w * 0.05, 0, 0, Math.PI * 2);
  ctx.fillStyle = c.bambooDark;
  ctx.fill();
}

function nightcap(ctx: CanvasRenderingContext2D, w: number, topY: number, c: CamColors) {
  const y = topY + w * 0.02;
  ctx.beginPath();
  ctx.moveTo(-w * 0.44, y);
  ctx.quadraticCurveTo(-w * 0.3, y - w * 0.55, w * 0.18, y - w * 0.62);
  ctx.quadraticCurveTo(w * 0.5, y - w * 0.6, w * 0.6, y - w * 0.3);
  ctx.quadraticCurveTo(w * 0.42, y - w * 0.34, w * 0.44, y);
  ctx.closePath();
  ctx.fillStyle = c.cap;
  ctx.fill();
  // White band.
  ctx.beginPath();
  ctx.roundRect(-w * 0.48, y - w * 0.06, w * 0.96, w * 0.12, w * 0.06);
  ctx.fillStyle = c.white;
  ctx.fill();
  // Pompom.
  ctx.beginPath();
  ctx.arc(w * 0.6, y - w * 0.28, w * 0.075, 0, Math.PI * 2);
  ctx.fill();
}

/** Where floating marks come from, relative to the face, for the live particle system. */
export function emitPoint(f: FaceFrame, kind: "heart" | "z", n: number): Point {
  const w = f.width;
  const top = local(f, f.top);
  if (kind === "z") return toScreen(f, { x: w * 0.62, y: top.y - w * 0.38 });
  // Hearts: around the head, alternating sides.
  const side = n % 2 === 0 ? -1 : 1;
  return toScreen(f, { x: side * w * (0.55 + (n % 3) * 0.05), y: top.y + w * 0.1 });
}

function toScreen(f: FaceFrame, p: Point): Point {
  return {
    x: f.center.x + f.right.x * p.x - f.up.x * p.y,
    y: f.center.y + f.right.y * p.x - f.up.y * p.y,
  };
}

function stillMarks(ctx: CanvasRenderingContext2D, w: number, topY: number, kind: "heart" | "z", c: CamColors) {
  const spots =
    kind === "z"
      ? [
          { x: 0.7, y: -0.5, s: 0.09 },
          { x: 0.85, y: -0.68, s: 0.12 },
        ]
      : [
          { x: -0.62, y: 0.05, s: 0.08 },
          { x: 0.64, y: -0.05, s: 0.1 },
          { x: -0.5, y: -0.25, s: 0.06 },
        ];
  for (const p of spots) {
    if (kind === "z") drawZ(ctx, p.x * w, topY + p.y * w, p.s * w, c);
    else drawHeart(ctx, p.x * w, topY + w * 0.2 + p.y * w, p.s * w, c.heart);
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, s: Scene) {
  for (const p of s.particles) {
    ctx.save();
    ctx.globalAlpha = particleAlpha(p);
    if (p.kind === "heart") drawHeart(ctx, p.x, p.y, p.size, s.colors.heart);
    else drawZ(ctx, p.x, p.y, p.size, s.colors);
    ctx.restore();
  }
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  const s = size / 2;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.7, y - s * 1.4, x, y - s * 0.45);
  ctx.bezierCurveTo(x + s * 0.7, y - s * 1.4, x + s * 1.6, y - s * 0.2, x, y + s * 0.9);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawZ(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, c: CamColors) {
  ctx.font = `800 ${Math.max(8, size)}px ui-rounded, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = size * 0.18;
  ctx.strokeStyle = c.cap;
  ctx.strokeText("z", x, y);
  ctx.fillStyle = c.white;
  ctx.fillText("z", x, y);
}

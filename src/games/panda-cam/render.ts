/**
 * Draws one Panda Cam frame: the camera picture (mirrored for the front
 * camera, with an optional colour tint), then the chosen panda filter on every
 * tracked face. Props (ears, glasses, crown, nightcap) sit on the head in 3D:
 * they turn and tilt with it, swing on springs and cast soft shadows. Face
 * marks (eye patches, nose, blush) follow the face mesh. Everything is drawn
 * with canvas paths and gradients, no image files.
 */
import { type Particle, particleAlpha } from "./capture";
import { planeTransform, project, type FaceFrame, type Point, type Pose } from "./face";

export type FilterId = "panda" | "shades" | "bamboo" | "sleepy" | "hearts" | "none";
export type TintId = "natural" | "mono" | "warm" | "bamboo" | "blossom";

export const FILTERS: { id: FilterId; name: string; hint: string }[] = [
  { id: "panda", name: "Panda", hint: "Raise your eyebrows to perk the ears up. Open your mouth for bamboo leaves." },
  { id: "shades", name: "Panda Shades", hint: "Raise your eyebrows to push the shades up. Smile for a glint." },
  { id: "bamboo", name: "Bamboo Crown", hint: "Raise your eyebrows to grow the bamboo. Open your mouth for a leaf shower." },
  { id: "sleepy", name: "Sleepy Panda", hint: "Close your eyes to doze off. Yawn for a big Z." },
  { id: "hearts", name: "Hearts", hint: "Smile for heart eyes. Blow a kiss or open your mouth for hearts." },
  { id: "none", name: "No Filter", hint: "No filter." },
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
  innerLight: string;
  fur: string;
  blush: string;
  heart: string;
  bamboo: string;
  bambooDark: string;
  leaf: string;
  leafDark: string;
  cap: string;
  capDark: string;
  glint: string;
  gold: string;
  shadow: string;
};

export function readCamColors(el: Element): CamColors {
  const css = getComputedStyle(el);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    black: v("--pc-black", "#17151a"),
    white: v("--pc-white", "#fbfaf7"),
    inner: v("--pc-inner", "#4a4450"),
    innerLight: v("--pc-inner-light", "#9a7486"),
    fur: v("--pc-fur", "#4a4452"),
    blush: v("--pc-blush", "#ff8fb8"),
    heart: v("--pc-heart", "#ff4f93"),
    bamboo: v("--pc-bamboo", "#5fb45a"),
    bambooDark: v("--pc-bamboo-dark", "#3d8a3f"),
    leaf: v("--pc-leaf", "#8bd66d"),
    leafDark: v("--pc-leaf-dark", "#4f9f3e"),
    cap: v("--pc-cap", "#3d7bff"),
    capDark: v("--pc-cap-dark", "#2552c4"),
    glint: v("--pc-glint", "#ffffff"),
    gold: v("--pc-gold", "#ffd76a"),
    shadow: v("--pc-shadow", "rgba(10, 8, 14, 0.38)"),
  };
}

/** Per-face animation state, worked out by the play screen each frame. */
export type FaceFx = {
  /** Ear swing (radians) for the ears on the left and right of the picture. */
  ears: [number, number];
  /** 0..1: ears perked up (eyebrows raised). */
  perk: number;
  /** 0..1: shades pushed up onto the forehead. */
  slide: number;
  /** 0..1: bamboo grown taller. */
  grow: number;
  /** 0..1 smile and eyes-closed amounts. */
  smile: number;
  blink: number;
  /** Nightcap pompom swing (radians). */
  pompom: number;
  /** Lens glint sweep, 0..1 across, or below 0 when there is none. */
  glint: number;
  /** Seconds, for gentle idle sway. */
  t: number;
};

export const QUIET_FX: FaceFx = { ears: [0, 0], perk: 0, slide: 0, grow: 0, smile: 0, blink: 0, pompom: 0, glint: -1, t: 0 };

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
  faces: { frame: FaceFrame; fx: FaceFx }[];
  particles: Particle[];
  colors: CamColors;
  /** Draw still versions of anything that would float about. */
  still: boolean;
  /** The 3D filters, already drawn for this frame (WebGL); null draws the 2D ones. */
  overlay?: CanvasImageSource | null;
};

export function drawScene(ctx: CanvasRenderingContext2D, video: CanvasImageSource, s: Scene): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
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
  if (s.overlay) {
    ctx.drawImage(s.overlay, 0, 0, s.w, s.h);
    for (const face of s.faces) drawExtras(ctx, face.frame, face.fx, s);
  } else {
    for (const face of s.faces) drawFilter(ctx, face.frame, face.fx, s);
  }
  drawParticles(ctx, s);
}

// ---------------------------------------------------------------- helpers

/** Converts a canvas point into the face's own 2D frame (x along the eyes, y down the face). */
function local(f: FaceFrame, p: Point): Point {
  const dx = p.x - f.center.x;
  const dy = p.y - f.center.y;
  return { x: dx * f.right.x + dy * f.right.y, y: -(dx * f.up.x + dy * f.up.y) };
}

/** Draws in a flat plane on the head (units: face widths, y down). */
function onPlane(ctx: CanvasRenderingContext2D, pose: Pose, r: number, u: number, d: number, tilt: number, draw: () => void) {
  ctx.save();
  ctx.setTransform(...planeTransform(pose, r, u, d, tilt));
  draw();
  ctx.restore();
}

/** A soft drop shadow for props (shadows are in screen pixels, not plane units). */
function propShadow(ctx: CanvasRenderingContext2D, pose: Pose, c: CamColors, strength = 1) {
  ctx.shadowColor = c.shadow;
  ctx.shadowBlur = pose.unit * 0.06 * strength;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = pose.unit * 0.025 * strength;
}

function noShadow(ctx: CanvasRenderingContext2D) {
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
}

/** A repeatable 0..1 value per index, for fur and leaf variety without flicker. */
const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// ---------------------------------------------------------------- filters

function drawFilter(ctx: CanvasRenderingContext2D, f: FaceFrame, fx: FaceFx, s: Scene): void {
  if (s.filter === "none") return;
  const c = s.colors;
  switch (s.filter) {
    case "panda":
      patches(ctx, f, c);
      blush(ctx, f, c, fx.smile);
      nose(ctx, f, c);
      ears(ctx, f.pose, fx, c);
      break;
    case "shades":
      blush(ctx, f, c, fx.smile * 0.6);
      nose(ctx, f, c);
      ears(ctx, f.pose, fx, c);
      shades(ctx, f, fx, c);
      break;
    case "bamboo":
      blush(ctx, f, c, fx.smile);
      ears(ctx, f.pose, fx, c);
      crown(ctx, f.pose, fx, c);
      break;
    case "sleepy":
      patches(ctx, f, c);
      blush(ctx, f, c, 0);
      nose(ctx, f, c);
      nightcap(ctx, f.pose, fx, c);
      if (s.still) stillMarks(ctx, f, "z", c);
      break;
    case "hearts":
      blush(ctx, f, c, Math.max(0.4, fx.smile));
      nose(ctx, f, c);
      ears(ctx, f.pose, fx, c);
      if (fx.smile > 0.3) heartEyes(ctx, f, (fx.smile - 0.3) / 0.7, c);
      if (s.still) stillMarks(ctx, f, "heart", c);
      break;
  }
}

/** What stays 2D on top of the 3D filters: heart eyes and the still marks. */
function drawExtras(ctx: CanvasRenderingContext2D, f: FaceFrame, fx: FaceFx, s: Scene): void {
  if (s.filter === "hearts") {
    if (fx.smile > 0.3) heartEyes(ctx, f, (fx.smile - 0.3) / 0.7, s.colors);
    if (s.still) stillMarks(ctx, f, "heart", s.colors);
  } else if (s.filter === "sleepy" && s.still) stillMarks(ctx, f, "z", s.colors);
}

/** Fluffy panda ears on top of the head, swinging on springs and perking up. */
function ears(ctx: CanvasRenderingContext2D, pose: Pose, fx: FaceFx, c: CamColors) {
  const sway = Math.sin(fx.t * 1.7) * 0.03;
  for (const side of [-1, 1] as const) {
    const swing = fx.ears[side < 0 ? 0 : 1] + sway * side;
    const u = 0.6 + fx.perk * 0.07;
    onPlane(ctx, pose, side * 0.42, u, -0.08, 0.15, () => {
      // Pivot at the base of the ear, where it meets the head.
      ctx.translate(0, 0.14);
      ctx.rotate(swing + side * fx.perk * 0.12);
      const grow = 1 + fx.perk * 0.14;
      ctx.scale(grow, grow);
      ctx.translate(0, -0.14);
      const r = 0.185;
      propShadow(ctx, pose, c);
      const fur = ctx.createRadialGradient(-0.05 * side, -0.07, 0.01, 0, 0, r * 1.08);
      fur.addColorStop(0, c.fur);
      fur.addColorStop(0.55, c.black);
      fur.addColorStop(1, c.black);
      ctx.fillStyle = fur;
      // A soft, slightly tufted outline instead of a perfect circle.
      ctx.beginPath();
      const steps = 56;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const tuft = (hash(i % steps + (side > 0 ? 70 : 0)) - 0.5) * 0.016 + Math.sin(a * 9) * 0.004;
        const rr = r + tuft;
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      noShadow(ctx);
      // A few fine hairs along the top, catching the light.
      ctx.strokeStyle = c.fur;
      ctx.globalAlpha = 0.55;
      ctx.lineCap = "round";
      ctx.lineWidth = 0.006;
      ctx.beginPath();
      for (let i = 0; i < 14; i++) {
        const a = Math.PI * (1.08 + (i / 14) * 0.84) + (hash(i + 9) - 0.5) * 0.1;
        const len = 0.012 + hash(i * 5 + (side > 0 ? 3 : 0)) * 0.016;
        ctx.moveTo(Math.cos(a) * (r - 0.012), Math.sin(a) * (r - 0.012));
        ctx.lineTo(Math.cos(a) * (r + len), Math.sin(a) * (r + len));
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      // Inner ear: soft and matte, a little towards the face.
      const inner = ctx.createRadialGradient(0.01 * side, 0.045, 0.01, 0.01 * side, 0.03, 0.1);
      inner.addColorStop(0, c.inner);
      inner.addColorStop(0.75, c.inner);
      inner.addColorStop(1, c.black);
      ctx.fillStyle = inner;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.ellipse(0.012 * side, 0.03, 0.085, 0.092, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      // Rim light on the outer top edge.
      ctx.strokeStyle = c.glint;
      ctx.globalAlpha = 0.16;
      ctx.lineWidth = 0.02;
      ctx.beginPath();
      ctx.arc(0, 0, r - 0.025, Math.PI * (side < 0 ? 1.05 : 1.55), Math.PI * (side < 0 ? 1.45 : 1.95));
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
  }
}

/** Black patches around both eyes with soft edges; the eyes are cut out so they still show. */
function patches(ctx: CanvasRenderingContext2D, f: FaceFrame, c: CamColors) {
  const w = f.width;
  ctx.save();
  ctx.translate(f.center.x, f.center.y);
  ctx.rotate(f.angle);
  f.eyes.forEach((eye, i) => {
    const side = i === 0 ? -1 : 1;
    const ec = local(f, eye.center);
    const cx = ec.x + side * w * 0.028;
    const cy = ec.y + w * 0.035;
    const rx = w * 0.165;
    const ry = w * 0.12;
    const rot = side * 0.48;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, c.black);
    g.addColorStop(0.78, c.black);
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    // The eye, in this squashed, turned space, a little larger than the eyelids.
    const cos = Math.cos(-rot);
    const sin = Math.sin(-rot);
    eye.outline.forEach((p, j) => {
      const l = local(f, p);
      const ex = ec.x + (l.x - ec.x) * 1.3 - cx;
      const ey = ec.y + (l.y - ec.y) * 1.65 - cy;
      const x = ex * cos - ey * sin;
      const y = (ex * sin + ey * cos) / (ry / rx);
      if (j === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill("evenodd");
    ctx.restore();
  });
  ctx.restore();
}

function nose(ctx: CanvasRenderingContext2D, f: FaceFrame, c: CamColors) {
  const w = f.width;
  ctx.save();
  ctx.translate(f.center.x, f.center.y);
  ctx.rotate(f.angle);
  const n = local(f, f.nose);
  const nw = w * 0.095;
  const nh = w * 0.062;
  ctx.shadowColor = c.shadow;
  ctx.shadowBlur = w * 0.03;
  ctx.shadowOffsetY = w * 0.012;
  const g = ctx.createRadialGradient(n.x - nw * 0.3, n.y - nh * 0.5, 0, n.x, n.y, nw * 1.2);
  g.addColorStop(0, c.fur);
  g.addColorStop(0.5, c.black);
  g.addColorStop(1, c.black);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(n.x - nw, n.y - nh * 0.6);
  ctx.quadraticCurveTo(n.x, n.y - nh * 1.15, n.x + nw, n.y - nh * 0.6);
  ctx.quadraticCurveTo(n.x + nw * 0.6, n.y + nh, n.x, n.y + nh);
  ctx.quadraticCurveTo(n.x - nw * 0.6, n.y + nh, n.x - nw, n.y - nh * 0.6);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = c.glint;
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.ellipse(n.x - nw * 0.35, n.y - nh * 0.5, nw * 0.24, nh * 0.17, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Soft blush on both cheeks; a smile makes it glow. */
function blush(ctx: CanvasRenderingContext2D, f: FaceFrame, c: CamColors, smile: number) {
  const w = f.width;
  ctx.save();
  ctx.translate(f.center.x, f.center.y);
  ctx.rotate(f.angle);
  ctx.globalAlpha = 0.42 + smile * 0.38;
  for (const cheek of f.cheeks) {
    const p = local(f, cheek);
    const r = w * (0.1 + smile * 0.025);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1, 0.62);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, c.blush);
    g.addColorStop(0.55, c.blush);
    g.addColorStop(1, "rgba(255, 143, 184, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** Round panda shades that sit on the eyes, with arms going back to the ears. */
function shades(ctx: CanvasRenderingContext2D, f: FaceFrame, fx: FaceFx, c: CamColors) {
  const pose = f.pose;
  const cosYaw = Math.max(0.35, Math.cos(pose.yaw));
  const eyeGap = Math.hypot(f.eyes[1].center.x - f.eyes[0].center.x, f.eyes[1].center.y - f.eyes[0].center.y);
  const half = Math.min(0.27, Math.max(0.17, eyeGap / 2 / (pose.unit * cosYaw)));
  const r = 0.15;
  const u = fx.slide * 0.44;
  // Arms first, so the frames cover them.
  ctx.save();
  ctx.strokeStyle = c.black;
  ctx.lineCap = "round";
  ctx.lineWidth = pose.unit * 0.022;
  for (const side of [-1, 1]) {
    const a = project(pose, side * (half + r), u + 0.02, 0.02);
    const b = project(pose, side * 0.5, u - 0.02, -0.6);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
  onPlane(ctx, pose, 0, u, 0.06, 0, () => {
    propShadow(ctx, pose, c, 0.8);
    // Bridge.
    ctx.strokeStyle = c.black;
    ctx.lineCap = "round";
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    ctx.moveTo(-half + r * 0.92, -0.02);
    ctx.quadraticCurveTo(0, -0.08, half - r * 0.92, -0.02);
    ctx.stroke();
    for (const side of [-1, 1]) {
      const x = side * half;
      // Little ears on the outer top of each frame.
      ctx.fillStyle = c.black;
      ctx.beginPath();
      ctx.arc(x + side * r * 0.72, -r * 0.84, r * 0.33, 0, Math.PI * 2);
      ctx.fill();
      // Tinted lens.
      const lens = ctx.createLinearGradient(x, -r, x, r);
      lens.addColorStop(0, "rgba(10, 10, 20, 0.82)");
      lens.addColorStop(1, "rgba(40, 36, 60, 0.5)");
      ctx.fillStyle = lens;
      ctx.beginPath();
      ctx.arc(x, 0, r, 0, Math.PI * 2);
      ctx.fill();
      noShadow(ctx);
      // Frame with a light edge on top.
      ctx.lineWidth = 0.034;
      ctx.strokeStyle = c.black;
      ctx.stroke();
      ctx.lineWidth = 0.01;
      ctx.strokeStyle = c.fur;
      ctx.beginPath();
      ctx.arc(x, 0, r + 0.008, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      // Reflections, clipped to the lens.
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, 0, r - 0.01, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = c.glint;
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.ellipse(x - r * 0.35, -r * 0.4, r * 0.42, r * 0.16, -0.6, 0, Math.PI * 2);
      ctx.fill();
      if (fx.glint >= 0) {
        const gx = x - r * 1.6 + fx.glint * r * 3.2;
        ctx.globalAlpha = 0.65 * Math.sin(fx.glint * Math.PI);
        ctx.beginPath();
        ctx.moveTo(gx - 0.03, -r);
        ctx.lineTo(gx + 0.03, -r);
        ctx.lineTo(gx - 0.05, r);
        ctx.lineTo(gx - 0.11, r);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  });
}

/** A crown of bamboo stalks and leaves; it grows taller when the eyebrows go up. */
function crown(ctx: CanvasRenderingContext2D, pose: Pose, fx: FaceFx, c: CamColors) {
  onPlane(ctx, pose, 0, 0.56, -0.06, 0.35, () => {
    const stalks = [-0.26, -0.13, 0, 0.13, 0.26];
    propShadow(ctx, pose, c, 0.9);
    stalks.forEach((x, i) => {
      const tall = (i === 2 ? 0.62 : i % 2 ? 0.52 : 0.42) * (1 + fx.grow * 0.45);
      const sway = Math.sin(fx.t * 2.1 + i) * 0.04 + fx.smile * Math.sin(fx.t * 9 + i * 2) * 0.08;
      ctx.save();
      ctx.translate(x, Math.abs(x) * 0.25);
      ctx.rotate(x * 0.9 + sway);
      const sw = 0.074;
      const g = ctx.createLinearGradient(-sw / 2, 0, sw / 2, 0);
      g.addColorStop(0, c.leaf);
      g.addColorStop(0.45, c.bamboo);
      g.addColorStop(1, c.bambooDark);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(-sw / 2, -tall, sw, tall, sw * 0.4);
      ctx.fill();
      noShadow(ctx);
      // Joints.
      ctx.strokeStyle = c.bambooDark;
      ctx.lineWidth = 0.012;
      for (const k of [0.3, 0.62]) {
        ctx.beginPath();
        ctx.moveTo(-sw / 2, -tall * k);
        ctx.lineTo(sw / 2, -tall * k);
        ctx.stroke();
        ctx.strokeStyle = c.leaf;
        ctx.lineWidth = 0.006;
        ctx.beginPath();
        ctx.moveTo(-sw / 2, -tall * k - 0.008);
        ctx.lineTo(sw / 2, -tall * k - 0.008);
        ctx.stroke();
        ctx.strokeStyle = c.bambooDark;
        ctx.lineWidth = 0.012;
      }
      // Leaves from the joints.
      leafShape(ctx, sw * 0.6, -tall * 0.66, 0.15, -0.7 + sway * 2, c);
      leafShape(ctx, -sw * 0.6, -tall * 0.34, 0.12, Math.PI + 0.6 - sway * 2, c);
      if (i === 2) leafShape(ctx, 0, -tall, 0.13, -Math.PI / 2 + 0.5 + sway * 2, c);
      ctx.restore();
      propShadow(ctx, pose, c, 0.9);
    });
    noShadow(ctx);
    // The band holding the stalks.
    const band = ctx.createLinearGradient(0, -0.03, 0, 0.07);
    band.addColorStop(0, c.bamboo);
    band.addColorStop(1, c.bambooDark);
    ctx.fillStyle = band;
    ctx.beginPath();
    ctx.ellipse(0, 0.03, 0.37, 0.055, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = c.leaf;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 0.01;
    ctx.beginPath();
    ctx.ellipse(0, 0.02, 0.34, 0.035, 0, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.globalAlpha = 1;
  });
}

/** A bamboo leaf at (x, y) pointing along `angle`, `len` long. */
function leafShape(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, angle: number, c: CamColors) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const g = ctx.createLinearGradient(0, -len * 0.25, 0, len * 0.25);
  g.addColorStop(0, c.leaf);
  g.addColorStop(1, c.leafDark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -len * 0.3, len, 0);
  ctx.quadraticCurveTo(len * 0.5, len * 0.3, 0, 0);
  ctx.fill();
  ctx.strokeStyle = c.leafDark;
  ctx.lineWidth = len * 0.05;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len * 0.9, 0);
  ctx.stroke();
  ctx.restore();
}

/** A floppy nightcap whose pompom swings as the head moves. */
function nightcap(ctx: CanvasRenderingContext2D, pose: Pose, fx: FaceFx, c: CamColors) {
  onPlane(ctx, pose, 0, 0.5, -0.04, 0.2, () => {
    // The tip hangs to the right and swings about the cap's top.
    const pivot = { x: 0.12, y: -0.42 };
    const a = fx.pompom + 0.1 * fx.blink;
    const rot = (p: { x: number; y: number }) => ({
      x: pivot.x + (p.x - pivot.x) * Math.cos(a) - (p.y - pivot.y) * Math.sin(a),
      y: pivot.y + (p.x - pivot.x) * Math.sin(a) + (p.y - pivot.y) * Math.cos(a),
    });
    const tip = rot({ x: 0.62, y: -0.28 });
    const bend = rot({ x: 0.5, y: -0.6 });
    propShadow(ctx, pose, c);
    const g = ctx.createLinearGradient(-0.4, -0.5, 0.5, 0.05);
    g.addColorStop(0, c.cap);
    g.addColorStop(1, c.capDark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-0.46, 0);
    ctx.quadraticCurveTo(-0.32, -0.56, 0.16, -0.62);
    ctx.quadraticCurveTo(bend.x, bend.y, tip.x, tip.y);
    ctx.quadraticCurveTo(0.42, -0.36, 0.46, 0);
    ctx.closePath();
    ctx.fill();
    noShadow(ctx);
    // Folds.
    ctx.strokeStyle = c.capDark;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 0.016;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-0.2, -0.08);
    ctx.quadraticCurveTo(-0.1, -0.3, 0.08, -0.46);
    ctx.moveTo(0.18, -0.12);
    ctx.quadraticCurveTo(0.26, -0.3, 0.36, -0.4);
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Fluffy band.
    fluff(ctx, c, (i, n) => ({ x: -0.47 + (0.94 * i) / (n - 1), y: 0.012 * Math.sin(i * 2.3) }), 22, 0.058);
    // Pompom.
    fluff(ctx, c, (i, n) => {
      const ang = (i / n) * Math.PI * 2;
      return { x: tip.x + Math.cos(ang) * 0.045, y: tip.y + Math.sin(ang) * 0.045 };
    }, 8, 0.055);
  });
}

/** Overlapping soft white puffs: the nightcap's band and pompom. */
function fluff(ctx: CanvasRenderingContext2D, c: CamColors, at: (i: number, n: number) => { x: number; y: number }, n: number, r: number) {
  for (let i = 0; i < n; i++) {
    const p = at(i, n);
    const g = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
    g.addColorStop(0, c.glint);
    g.addColorStop(0.7, c.white);
    g.addColorStop(1, "rgba(200, 196, 210, 1)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Hearts over both eyes, growing with the smile. */
function heartEyes(ctx: CanvasRenderingContext2D, f: FaceFrame, amount: number, c: CamColors) {
  const size = f.width * (0.13 + 0.07 * amount);
  for (const eye of f.eyes) {
    ctx.save();
    ctx.translate(eye.center.x, eye.center.y);
    ctx.rotate(f.angle);
    ctx.globalAlpha = Math.min(1, amount * 1.6);
    ctx.shadowColor = c.shadow;
    ctx.shadowBlur = f.width * 0.03;
    ctx.shadowOffsetY = f.width * 0.01;
    drawHeart(ctx, 0, 0, size, c);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- floating marks

/** Where floating marks come from, for the live particle system. */
export function emitPoint(f: FaceFrame, kind: "heart" | "z", n: number): Point {
  if (kind === "z") return project(f.pose, 0.62, 0.95, -0.04);
  const side = n % 2 === 0 ? -1 : 1;
  return project(f.pose, side * (0.6 + (n % 3) * 0.05), 0.55, 0);
}

function stillMarks(ctx: CanvasRenderingContext2D, f: FaceFrame, kind: "heart" | "z", c: CamColors) {
  const w = f.pose.unit;
  const spots =
    kind === "z"
      ? [
          { r: 0.7, u: 1.05, s: 0.09 },
          { r: 0.86, u: 1.22, s: 0.12 },
        ]
      : [
          { r: -0.64, u: 0.45, s: 0.08 },
          { r: 0.66, u: 0.55, s: 0.1 },
          { r: -0.52, u: 0.72, s: 0.06 },
        ];
  for (const p of spots) {
    const at = project(f.pose, p.r, p.u, 0);
    if (kind === "z") drawZ(ctx, at.x, at.y, p.s * w, c);
    else drawHeart(ctx, at.x, at.y, p.s * w, c);
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, s: Scene) {
  for (const p of s.particles) {
    ctx.save();
    ctx.globalAlpha = particleAlpha(p);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.kind === "z" ? p.rot * 0.3 : p.rot);
    switch (p.kind) {
      case "heart":
        drawHeart(ctx, 0, 0, p.size, s.colors);
        break;
      case "z":
        drawZ(ctx, 0, 0, p.size, s.colors);
        break;
      case "leaf":
        leafShape(ctx, -p.size / 2, 0, p.size, 0, s.colors);
        break;
      case "sparkle": {
        const tw = 0.7 + 0.3 * Math.sin(p.age * 20 + p.spin * 10);
        drawSparkle(ctx, p.size * tw, s.colors);
        break;
      }
    }
    ctx.restore();
  }
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, c: CamColors) {
  const s = size / 2;
  const g = ctx.createLinearGradient(x, y - s, x, y + s);
  g.addColorStop(0, c.blush);
  g.addColorStop(1, c.heart);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.7, y - s * 1.4, x, y - s * 0.45);
  ctx.bezierCurveTo(x + s * 0.7, y - s * 1.4, x + s * 1.6, y - s * 0.2, x, y + s * 0.9);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = c.glint;
  ctx.globalAlpha *= 0.7;
  ctx.beginPath();
  ctx.ellipse(x - s * 0.5, y - s * 0.45, s * 0.22, s * 0.13, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawZ(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, c: CamColors) {
  ctx.font = `800 ${Math.max(8, size)}px ui-rounded, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.2;
  ctx.strokeStyle = c.capDark;
  ctx.strokeText("z", x, y);
  ctx.fillStyle = c.white;
  ctx.fillText("z", x, y);
}

/** A four-point twinkle with a soft glow. */
function drawSparkle(ctx: CanvasRenderingContext2D, size: number, c: CamColors) {
  const s = size / 2;
  ctx.shadowColor = c.gold;
  ctx.shadowBlur = s * 1.2;
  ctx.fillStyle = c.glint;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.quadraticCurveTo(s * 0.15, -s * 0.15, s, 0);
  ctx.quadraticCurveTo(s * 0.15, s * 0.15, 0, s);
  ctx.quadraticCurveTo(-s * 0.15, s * 0.15, -s, 0);
  ctx.quadraticCurveTo(-s * 0.15, -s * 0.15, 0, -s);
  ctx.fill();
}

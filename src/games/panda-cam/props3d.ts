/**
 * The 3D props for each filter, built in head space (face widths: r to the
 * right, u up, d towards the camera) and placed on the head with its pose.
 * Plain TypeScript; the WebGL renderer just draws the triangles.
 */
import type { FaceFrame } from "./face";
import { IDENTITY, Props, pitchM, rollM, type RGBA } from "./mesh3d";
import type { FaceFx, FilterId } from "./render";

export interface PropColors {
  black: RGBA;
  fur: RGBA;
  inner: RGBA;
  innerLight: RGBA;
  white: RGBA;
  lens: RGBA;
  bamboo: RGBA;
  bambooDark: RGBA;
  leaf: RGBA;
  cap: RGBA;
  capDark: RGBA;
  glint: RGBA;
}

/** "#rrggbb" or "rgb(a)(…)" to RGBA 0–1; anything else is grey. */
export function rgba(css: string, alpha = 1): RGBA {
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(css.trim());
  if (short) return [parseInt(short[1] + short[1], 16) / 255, parseInt(short[2] + short[2], 16) / 255, parseInt(short[3] + short[3], 16) / 255, alpha];
  const hex = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(css.trim());
  if (hex) {
    const v = parseInt(hex[1], 16);
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, alpha];
  }
  const m = /rgba?\(([^)]+)\)/i.exec(css);
  if (m) {
    const [r, g, b, a] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [r / 255, g / 255, b / 255, Number.isFinite(a) ? a * alpha : alpha];
  }
  return [0.5, 0.5, 0.5, alpha];
}

export function buildProps(filter: FilterId, f: FaceFrame, fx: FaceFx, c: PropColors): Props {
  const p = new Props(f.pose);
  switch (filter) {
    case "panda":
    case "hearts":
      ears(p, fx, c);
      break;
    case "shades":
      ears(p, fx, c);
      shades(p, f, fx, c);
      break;
    case "bamboo":
      ears(p, fx, c);
      crown(p, fx, c);
      break;
    case "sleepy":
      nightcap(p, fx, c);
      break;
    case "none":
      break;
  }
  return p;
}

/** Round furry ears that swing on their springs and perk up. */
function ears(p: Props, fx: FaceFx, c: PropColors) {
  const sway = Math.sin(fx.t * 1.7) * 0.03;
  const grow = 1 + fx.perk * 0.14;
  for (const side of [-1, 1] as const) {
    const swing = fx.ears[side < 0 ? 0 : 1] + sway * side + side * fx.perk * 0.12;
    // Swinging about the base, where the ear meets the head.
    const m = rollM(-swing);
    const base: [number, number, number] = [side * 0.4, 0.46 + fx.perk * 0.07, -0.16];
    const at = (x: number, y: number, z: number): [number, number, number] => {
      const v = [m[0][0] * x + m[0][1] * y + m[0][2] * z, m[1][0] * x + m[1][1] * y + m[1][2] * z, m[2][0] * x + m[2][1] * y + m[2][2] * z];
      return [base[0] + v[0], base[1] + v[1], base[2] + v[2]];
    };
    p.ellipsoid(at(0, 0.17 * grow, 0), [0.22 * grow, 0.21 * grow, 0.08 * grow], c.black, m, 18);
    p.ellipsoid(at(side * 0.015, 0.15 * grow, 0.05 * grow), [0.12 * grow, 0.115 * grow, 0.04 * grow], c.innerLight, m, 16);
  }
}

/** Round panda glasses with little ears, sitting on the eyes, arms going back. */
function shades(p: Props, f: FaceFrame, fx: FaceFx, c: PropColors) {
  const eyeGap = Math.hypot(f.eyes[1].center.x - f.eyes[0].center.x, f.eyes[1].center.y - f.eyes[0].center.y);
  const half = Math.min(0.27, Math.max(0.17, eyeGap / 2 / (f.pose.unit * Math.max(0.35, Math.cos(f.pose.yaw)))));
  const u = fx.slide * 0.44;
  const r = 0.15;
  for (const side of [-1, 1]) {
    const x = side * half;
    p.disc([x, u, 0.11], r, c.lens);
    p.torus([x, u, 0.12], r, 0.024, c.black);
    p.ellipsoid([x + side * r * 0.72, u + r * 0.84, 0.11], [0.05, 0.05, 0.035], c.black);
    p.tube([x + side * (r + 0.01), u + 0.02, 0.11], [side * 0.5, u - 0.02, -0.55], 0.014, 0.014, c.black, 6);
  }
  p.tube([-half + r * 0.95, u + 0.03, 0.13], [half - r * 0.95, u + 0.03, 0.13], 0.018, 0.018, c.black, 6);
  // A smile sweeps a glint across both lenses.
  if (fx.glint >= 0) {
    for (const side of [-1, 1]) {
      const x = side * half - r * 0.8 + fx.glint * r * 1.6;
      p.tube([x - 0.04, u + r * 0.6, 0.125], [x + 0.04, u - r * 0.6, 0.125], 0.014, 0.014, c.glint, 4);
    }
  }
}

/** A crown of bamboo stalks on top of the head; they grow when the eyebrows go up. */
function crown(p: Props, fx: FaceFx, c: PropColors) {
  const centre: [number, number, number] = [0, 0.6, -0.34];
  // The band lies flat round the top of the head.
  p.torus(centre, 0.38, 0.045, c.bambooDark, pitchM(Math.PI / 2));
  const stalks = [-0.9, -0.45, 0, 0.45, 0.9];
  stalks.forEach((a, i) => {
    const tall = (i === 2 ? 0.6 : i % 2 ? 0.5 : 0.42) * (1 + fx.grow * 0.45);
    const sway = Math.sin(fx.t * 2.1 + i) * 0.05 + fx.smile * Math.sin(fx.t * 9 + i * 2) * 0.08;
    const bx = centre[0] + Math.sin(a) * 0.36;
    const bd = centre[2] + Math.cos(a) * 0.36;
    const top: [number, number, number] = [bx + (Math.sin(a) * 0.35 + sway) * tall, centre[1] + tall, bd + Math.cos(a) * 0.1 * tall];
    p.tube([bx, centre[1], bd], top, 0.04, 0.034, c.bamboo, 8);
    for (const k of [0.35, 0.7]) {
      const j: [number, number, number] = [bx + (top[0] - bx) * k, centre[1] + tall * k, bd + (top[2] - bd) * k];
      p.torus(j, 0.04, 0.01, c.bambooDark, pitchM(Math.PI / 2), 10);
    }
    p.ellipsoid([top[0] + 0.07, top[1] - 0.06, top[2]], [0.1, 0.025, 0.04], c.leaf, rollM(-0.7 + sway * 2), 10);
  });
}

/** A floppy nightcap with a fluffy band and a pompom that swings. */
function nightcap(p: Props, fx: FaceFx, c: PropColors) {
  const base: [number, number, number] = [0, 0.52, -0.3];
  const a = fx.pompom + 0.1 * fx.blink;
  const tip: [number, number, number] = [0.5 + Math.sin(a) * 0.25, 1.02 - (1 - Math.cos(a)) * 0.25, -0.35];
  // The cap: a cone from the band to the drooping tip, with a fold half way.
  const mid: [number, number, number] = [0.12 + Math.sin(a) * 0.08, 0.95, -0.32];
  p.tube(base, mid, 0.46, 0.2, c.cap, 18);
  p.tube(mid, tip, 0.2, 0.02, c.capDark, 14);
  p.torus(base, 0.46, 0.075, c.white, pitchM(Math.PI / 2), 24);
  p.ellipsoid(tip, [0.09, 0.09, 0.09], c.white, IDENTITY, 12);
}

/**
 * Panda Dash's light: where the sun and moon are, what colour and how strong
 * the light is at each point of the day, and where the puddles lie on the
 * path. Pure TypeScript (no browser APIs), shared by the 2D and WebGL
 * renderers and tested in `lighting.test.ts`.
 */
import { GROUND, W } from "./engine";

export type Vec3 = [number, number, number];

/** The sun (day) or moon (night) on its arc across the sky; `p` runs 0..1 along the arc. */
export function sunArc(t: number): { x: number; y: number; p: number; moon: boolean } {
  const moon = t >= 0.6;
  const p = moon ? (t - 0.6) / 0.4 : t / 0.6;
  return { x: W * (0.12 + p * 0.76), y: GROUND * (0.75 - Math.sin(p * Math.PI) * 0.55), p, moon };
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export interface Light {
  /** Direction towards the light: x right, y up, z towards the viewer; unit length. */
  dir: Vec3;
  /** Linear colour times strength of the direct light. */
  color: Vec3;
  /** How dark the ground shadows are (0..1). */
  shadow: number;
  /** Strength of the light shafts through the bamboo. */
  shafts: number;
  /** How thick the mist is. */
  fog: number;
}

const SUN_HIGH: Vec3 = [1.0, 0.95, 0.86];
const SUN_LOW: Vec3 = [1.0, 0.56, 0.3];
const MOON: Vec3 = [0.5, 0.62, 1.0];

/** The direct light at day phase `t` (0..1, see `dayPhase`). */
export function lightAt(t: number): Light {
  const arc = sunArc(t);
  const elevation = Math.sin(arc.p * Math.PI); // 0 at the horizon, 1 overhead
  const dx = (arc.x - W / 2) / (W / 2);
  const dy = 0.25 + elevation * 1.15;
  const len = Math.hypot(dx, dy, 0.7);
  const dir: Vec3 = [dx / len, dy / len, 0.7 / len];
  // Fade the light near the horizon so the hand-over from sun to moon is soft.
  const rise = 0.18 + 0.82 * smoothstep(0, 0.14, Math.min(arc.p, 1 - arc.p));
  let color: Vec3;
  if (arc.moon) {
    color = MOON.map((c) => c * 0.34 * rise) as Vec3;
  } else {
    const warm = 1 - smoothstep(0.15, 0.75, elevation);
    color = lerp3(SUN_HIGH, SUN_LOW, warm).map((c) => c * (0.85 + 0.25 * elevation) * rise) as Vec3;
  }
  const dawn = t > 0.86 || t < 0.04 ? 1 : 0;
  return {
    dir,
    color,
    shadow: arc.moon ? 0.4 * rise : 0.78 * rise,
    shafts: arc.moon ? 0.25 * rise : (0.45 + 0.55 * (1 - elevation)) * rise,
    fog: arc.moon ? 0.55 : 0.4 + dawn * 0.12 + (1 - elevation) * 0.12,
  };
}

/** The ACES filmic curve (Narkowicz's fit), for tests and for matching the shader. */
export function acesFilm(x: number): number {
  return clamp01((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14));
}

export interface Puddle {
  /** Centre on screen, in field units. */
  x: number;
  y: number;
  /** Half width and half height. */
  rx: number;
  ry: number;
}

const PUDDLE_GAP = 560;
function hash(a: number, b = 0) {
  const x = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453;
  return x - Math.floor(x);
}

/** The puddles on screen when the run has gone `dist`; fixed to the path, so they scroll with it. */
export function puddlesAt(dist: number): Puddle[] {
  const out: Puddle[] = [];
  const first = Math.floor((dist - 200) / PUDDLE_GAP);
  const last = Math.floor((dist + W + 200) / PUDDLE_GAP);
  for (let i = Math.max(1, first); i <= last; i++) {
    if (hash(i, 9) < 0.35) continue;
    const rx = 30 + hash(i, 2) * 38;
    const x = i * PUDDLE_GAP + 80 + hash(i, 1) * (PUDDLE_GAP - 160 - rx * 2) + rx - dist;
    if (x + rx < -10 || x - rx > W + 10) continue;
    out.push({ x, y: GROUND + 20 + hash(i, 3) * 14, rx, ry: 5 + hash(i, 4) * 3.5 });
  }
  return out.slice(0, 4);
}

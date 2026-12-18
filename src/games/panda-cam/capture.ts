/**
 * Capture helpers for Panda Cam: picking a video format the browser can
 * record, file names, the clip length limit, and the small particle system
 * behind the floating hearts and sleepy Zs. Plain TypeScript, unit tested.
 */

export const MAX_CLIP_MS = 10_000;

/** Formats to try for clips, best first. MP4 plays everywhere; WebM is the fallback. */
export const CLIP_TYPES = [
  "video/mp4;codecs=avc1",
  "video/mp4",
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
] as const;

/** The first clip format the browser can record, or null if it can't record at all. */
export function pickClipType(isSupported: (type: string) => boolean): string | null {
  for (const t of CLIP_TYPES) {
    try {
      if (isSupported(t)) return t;
    } catch {
      // Some browsers throw for unknown types; try the next.
    }
  }
  return null;
}

export function extensionFor(type: string): "mp4" | "webm" | "jpg" {
  if (type.startsWith("video/mp4")) return "mp4";
  if (type.startsWith("video/")) return "webm";
  return "jpg";
}

const pad = (n: number) => String(n).padStart(2, "0");

/** e.g. panda-cam-20261218-153012.jpg (local time). */
export function fileName(type: string, when: Date): string {
  const stamp = `${when.getFullYear()}${pad(when.getMonth() + 1)}${pad(when.getDate())}-${pad(when.getHours())}${pad(when.getMinutes())}${pad(when.getSeconds())}`;
  return `panda-cam-${stamp}.${extensionFor(type)}`;
}

/** "0:07" for a clip's running time. */
export function clipClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

export type ParticleKind = "heart" | "z" | "leaf" | "sparkle";

export type Particle = {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
  spin: number;
  /** Current turn (radians) and turn speed. */
  rot: number;
  vr: number;
  /** Downward pull in pixels per s² (leaves fall, hearts and Zs float). */
  gravity: number;
};

/** Seeded random numbers (mulberry32), so tests are repeatable. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const MAX_PARTICLES = 160;

/** Adds one particle at (x, y), drifting up; `scale` is the face width in pixels. */
export function spawn(list: Particle[], kind: ParticleKind, x: number, y: number, scale: number, rand: () => number): void {
  const s = scale / 300;
  add(list, {
    kind,
    x,
    y,
    vx: (rand() - 0.5) * 60 * s,
    vy: -(70 + rand() * 60) * s,
    size: baseSize(kind, rand) * s,
    age: 0,
    life: 1.4 + rand() * 0.8,
    spin: (rand() - 0.5) * 1.2,
    rot: (rand() - 0.5) * 0.6,
    vr: (rand() - 0.5) * 1.5,
    gravity: kind === "leaf" ? 160 * s : 0,
  });
}

/**
 * Throws `count` particles out from (x, y), spread around `angle` (radians,
 * 0 = right, -π/2 = up) by `spread`. Leaves then flutter down; the rest float.
 */
export function burst(
  list: Particle[],
  kind: ParticleKind,
  x: number,
  y: number,
  count: number,
  scale: number,
  rand: () => number,
  angle = -Math.PI / 2,
  spread = Math.PI * 0.9,
): void {
  const s = scale / 300;
  for (let i = 0; i < count; i++) {
    const a = angle + (rand() - 0.5) * spread;
    const speed = (150 + rand() * 170) * s;
    add(list, {
      kind,
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      size: baseSize(kind, rand) * s,
      age: 0,
      life: kind === "sparkle" ? 0.6 + rand() * 0.4 : 1.2 + rand() * 0.9,
      spin: (rand() - 0.5) * 1.2,
      rot: rand() * Math.PI * 2,
      vr: (rand() - 0.5) * (kind === "leaf" ? 7 : 3),
      gravity: kind === "leaf" ? 260 * s : kind === "sparkle" ? 40 * s : -30 * s,
    });
  }
}

function baseSize(kind: ParticleKind, rand: () => number): number {
  switch (kind) {
    case "heart":
      return 26 + rand() * 22;
    case "z":
      return 24 + rand() * 16;
    case "leaf":
      return 22 + rand() * 14;
    case "sparkle":
      return 14 + rand() * 12;
  }
}

function add(list: Particle[], p: Particle) {
  if (list.length >= MAX_PARTICLES) list.shift();
  list.push(p);
}

/** Moves particles on by `dt` seconds and drops the ones that have faded out. */
export function stepParticles(list: Particle[], dt: number): Particle[] {
  const out: Particle[] = [];
  for (const p of list) {
    const age = p.age + dt;
    if (age >= p.life) continue;
    // Air slows bursts down; leaves flutter side to side as they fall.
    const drag = Math.pow(0.35, dt);
    const flutter = p.kind === "leaf" ? Math.sin(age * 6 + p.spin * 5) * 40 * dt : Math.sin(age * 3 + p.spin * 5) * 0.6;
    const vx = p.vx * drag;
    const vy = p.vy * drag + p.gravity * dt;
    out.push({ ...p, age, vx, vy, x: p.x + vx * dt + flutter, y: p.y + vy * dt, rot: p.rot + p.vr * dt });
  }
  return out;
}

/** Fade-in then fade-out over a particle's life, 0..1. */
export function particleAlpha(p: Particle): number {
  const t = p.age / p.life;
  return t < 0.12 ? t / 0.12 : 1 - Math.max(0, (t - 0.6) / 0.4);
}

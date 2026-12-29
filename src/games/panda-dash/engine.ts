/**
 * Panda Dash: a panda runs along a forest path, jumping rocks, logs and
 * bamboo stumps, ducking under low branches and dodging crows (our own game
 * and art, in the endless-runner genre). Plain TypeScript: no React, no
 * browser APIs.
 *
 * Field W×H, y down, the path at GROUND. The panda stays at PANDA_X and the
 * world scrolls left, faster and faster. `step(state, input)` advances
 * 1/60 s and updates the state in place. Seeded randomness.
 */

export const W = 720;
export const H = 360;
export const STEP = 1 / 60;
export const GROUND = 304;
export const PANDA_X = 120;
const GRAVITY = 2700;
const JUMP_V = 900;
/** While the jump is held, gravity is lighter for this long: a higher jump. */
const HOLD_TIME = 0.2;
const START_SPEED = 390;
const MAX_SPEED = 960;
const ACCEL = 7;
/** Points per pixel run. */
const PER_PX = 0.025;
export const POINTS = { bao: 50 } as const;
/** The panda's box: standing and ducking (width, height). */
export const STAND = { w: 44, h: 58 };
export const DUCK = { w: 60, h: 34 };

export type Kind = "rock" | "log" | "stumps" | "branch" | "crow" | "bao";
export interface Thing {
  id: number;
  kind: Kind;
  x: number;
  /** Top of the thing. */
  y: number;
  w: number;
  h: number;
  /** Stumps: how many; crows: flight height (0 low, 1 middle, 2 high). */
  n: number;
  taken: boolean;
}

export interface Input {
  /** Jump is held. */
  jump: boolean;
  /** Duck is held. */
  duck: boolean;
}
export const NO_INPUT: Input = { jump: false, duck: false };

export type DashEvent = { type: "jump" } | { type: "land" } | { type: "bao"; x: number; y: number } | { type: "milestone"; score: number } | { type: "crash"; kind: Kind };

export interface State {
  seed: number;
  phase: "ready" | "play" | "over";
  time: number;
  speed: number;
  /** Pixels run. */
  dist: number;
  bonus: number;
  panda: { y: number; vy: number; air: boolean; ducking: boolean; held: number; jumpWasDown: boolean };
  things: Thing[];
  /** Pixels until the next obstacle. */
  gap: number;
  nextId: number;
  nextMilestone: number;
  events: DashEvent[];
}

function rand(s: State): number {
  s.seed = (s.seed + 0x6d2b79f5) >>> 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const score = (s: State) => Math.floor(s.dist * PER_PX) + s.bonus;

export function newGame(seed: number): State {
  return {
    seed: seed >>> 0,
    phase: "ready",
    time: 0,
    speed: START_SPEED,
    dist: 0,
    bonus: 0,
    panda: { y: GROUND, vy: 0, air: false, ducking: false, held: 0, jumpWasDown: false },
    things: [],
    gap: W * 0.7,
    nextId: 1,
    nextMilestone: 100,
    events: [],
  };
}

/** The panda's hit box (a little forgiving). */
export function pandaBox(s: State) {
  const size = s.panda.ducking && !s.panda.air ? DUCK : STAND;
  return { x: PANDA_X - size.w / 2 + 6, y: s.panda.y - size.h + 6, w: size.w - 12, h: size.h - 8 };
}

function spawn(s: State) {
  const d = Math.min(1, (s.speed - START_SPEED) / (MAX_SPEED - START_SPEED));
  const r = rand(s);
  const x = W + 60;
  let t: Thing;
  if (r < 0.26) {
    const big = rand(s) < 0.4;
    t = { id: s.nextId++, kind: "rock", x, y: GROUND - (big ? 36 : 26), w: big ? 44 : 32, h: big ? 36 : 26, n: 0, taken: false };
  } else if (r < 0.44) {
    t = { id: s.nextId++, kind: "log", x, y: GROUND - 30, w: 70, h: 30, n: 0, taken: false };
  } else if (r < 0.64) {
    const n = 1 + Math.floor(rand(s) * (d > 0.3 ? 3 : 2));
    const h = 40 + Math.floor(rand(s) * 3) * 8;
    t = { id: s.nextId++, kind: "stumps", x, y: GROUND - h, w: n * 20 + (n - 1) * 4, h, n, taken: false };
  } else if (r < 0.8 && s.dist > 1800) {
    // A low branch: duck under it (or it's too long to jump over).
    t = { id: s.nextId++, kind: "branch", x, y: GROUND - 92, w: 120, h: 52, n: 0, taken: false };
  } else if (s.dist > 3500) {
    const n = Math.floor(rand(s) * 3);
    const y = [GROUND - 42, GROUND - 74, GROUND - 120][n];
    t = { id: s.nextId++, kind: "crow", x, y, w: 46, h: 28, n, taken: false };
  } else {
    t = { id: s.nextId++, kind: "rock", x, y: GROUND - 26, w: 32, h: 26, n: 0, taken: false };
  }
  s.things.push(t);
  // A steamed bun now and then, where a jump will find it.
  if (rand(s) < 0.22 && t.kind !== "crow" && t.kind !== "branch") {
    s.things.push({ id: s.nextId++, kind: "bao", x: x + t.w / 2 - 14, y: GROUND - 150, w: 28, h: 24, n: 0, taken: false });
  }
  // Always room to land and jump again: a jump covers about 0.7 s of running.
  s.gap = s.speed * (0.78 + rand(s) * (0.6 - d * 0.25)) + t.w;
}

const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export function step(s: State, input: Input): void {
  if (s.phase === "over") return;
  const p = s.panda;
  if (s.phase === "ready") {
    if (!input.jump) return;
    s.phase = "play";
  }
  s.time += STEP;
  s.speed = Math.min(MAX_SPEED, s.speed + ACCEL * STEP);
  const dx = s.speed * STEP;
  s.dist += dx;

  // Jumping: a fresh press on the ground jumps; holding goes higher; ducking in the air drops fast.
  const pressed = input.jump && !p.jumpWasDown;
  p.jumpWasDown = input.jump;
  if (!p.air && pressed) {
    p.air = true;
    p.vy = -JUMP_V;
    p.held = 0;
    s.events.push({ type: "jump" });
  }
  if (p.air) {
    let g = GRAVITY;
    if (input.jump && p.vy < 0 && p.held < HOLD_TIME) {
      p.held += STEP;
      g *= 0.45;
    }
    if (input.duck) g *= 2.4;
    p.vy += g * STEP;
    p.y += p.vy * STEP;
    if (p.y >= GROUND) {
      p.y = GROUND;
      p.vy = 0;
      p.air = false;
      s.events.push({ type: "land" });
    }
  }
  p.ducking = input.duck;

  // The world slides past.
  for (const t of s.things) {
    t.x -= dx;
    if (t.kind === "crow") t.x -= 70 * STEP; // crows fly towards you
  }
  s.things = s.things.filter((t) => t.x + t.w > -60);
  s.gap -= dx;
  if (s.gap <= 0) spawn(s);

  // Bumps and buns.
  const box = pandaBox(s);
  for (const t of s.things) {
    if (t.taken) continue;
    const hit = t.kind === "branch" ? { x: t.x + 6, y: t.y, w: t.w - 12, h: t.h - 8 } : { x: t.x + 4, y: t.y + 4, w: t.w - 8, h: t.h - 6 };
    if (!overlap(box, hit)) continue;
    if (t.kind === "bao") {
      t.taken = true;
      s.bonus += POINTS.bao;
      s.events.push({ type: "bao", x: t.x + t.w / 2, y: t.y });
      continue;
    }
    s.phase = "over";
    s.events.push({ type: "crash", kind: t.kind });
    return;
  }

  while (score(s) >= s.nextMilestone) {
    s.events.push({ type: "milestone", score: s.nextMilestone });
    s.nextMilestone += 100;
  }
}

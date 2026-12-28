/**
 * Bamboo Ninja: fruit, bamboo and buns are tossed up from below; swipe to
 * slice them before they fall (our own game and art, in the slicing genre).
 * Plain TypeScript: no React, no browser APIs.
 *
 * Field W×H, y down. `step(state, input)` advances 1/60 s and updates the
 * state in place; `input.cuts` holds the blade's path since the last step
 * (line segments), and `input.stroke` identifies the current swipe, so
 * several slices in one swipe make a combo. Seeded randomness.
 *
 * Classic: three lives; a dropped fruit costs one; slicing a firecracker
 * ends the run. Zen: ninety seconds, no firecrackers, no lives.
 */

export const W = 640;
export const H = 760;
export const STEP = 1 / 60;
export const GRAVITY = 900;
export const LIVES = 3;
export const ZEN_SECONDS = 90;
const SLOW_TIME = 4;
const DOUBLE_TIME = 6;
/** How long a swipe may pause between slices and still count as one combo. */
const COMBO_GAP = 0.28;

export type Style = "classic" | "zen";
export type Kind = "peach" | "bamboo" | "lychee" | "dragonfruit" | "mango" | "bao" | "golden" | "lotus" | "firecracker";

/** Size (radius) and points for each kind. */
export const KINDS: Record<Kind, { r: number; points: number }> = {
  peach: { r: 44, points: 1 },
  bamboo: { r: 42, points: 1 },
  lychee: { r: 32, points: 2 },
  dragonfruit: { r: 48, points: 1 },
  mango: { r: 46, points: 1 },
  bao: { r: 43, points: 1 },
  golden: { r: 39, points: 10 },
  lotus: { r: 42, points: 2 },
  firecracker: { r: 34, points: 0 },
};
const FRUIT: Kind[] = ["peach", "bamboo", "lychee", "dragonfruit", "mango", "bao"];

export interface Item {
  id: number;
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  spin: number;
  /** Already cut (it leaves the field as two halves, drawn by the renderer). */
  cut: boolean;
}

export interface Input {
  /** The blade's path since the last step: [x1, y1, x2, y2] in field units. */
  cuts: [number, number, number, number][];
  /** Which swipe these cuts belong to (0: none). */
  stroke: number;
}
export const NO_INPUT: Input = { cuts: [], stroke: 0 };

export type NinjaEvent =
  | { type: "throw"; n: number }
  | { type: "slice"; id: number; kind: Kind; x: number; y: number; angle: number; vx: number; vy: number; points: number }
  | { type: "combo"; count: number; bonus: number; x: number; y: number }
  | { type: "drop"; kind: Kind; x: number }
  | { type: "boom"; x: number; y: number }
  | { type: "slow" }
  | { type: "double" }
  | { type: "over" };

export interface State {
  seed: number;
  style: Style;
  phase: "play" | "over";
  /** Seconds played (in game time, which slows under the lotus). */
  time: number;
  score: number;
  lives: number;
  items: Item[];
  nextId: number;
  /** Seconds until the next throw. */
  nextThrow: number;
  /** Seconds of slow time and double points left. */
  slow: number;
  double: number;
  /** The swipe being counted for a combo. */
  combo: { stroke: number; count: number; last: number; x: number; y: number };
  sliced: number;
  best: number;
  events: NinjaEvent[];
}

function rand(s: State): number {
  s.seed = (s.seed + 0x6d2b79f5) >>> 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function newGame(seed: number, style: Style = "classic"): State {
  return {
    seed: seed >>> 0,
    style,
    phase: "play",
    time: 0,
    score: 0,
    lives: LIVES,
    items: [],
    nextId: 1,
    nextThrow: 0.6,
    slow: 0,
    double: 0,
    combo: { stroke: 0, count: 0, last: -9, x: 0, y: 0 },
    sliced: 0,
    best: 0,
    events: [],
  };
}

/** How hard the throws are, 0 at the start to 1 after about three minutes. */
export const difficulty = (t: number) => Math.min(1, t / 180);
/** Seconds left in Zen. */
export const timeLeft = (s: State) => Math.max(0, ZEN_SECONDS - s.time);

function throwWave(s: State) {
  const d = difficulty(s.time);
  const n = 1 + Math.floor(rand(s) * (2 + d * 3.2));
  for (let i = 0; i < n; i++) {
    let kind: Kind = FRUIT[Math.floor(rand(s) * FRUIT.length)];
    const r = rand(s);
    if (s.style === "classic" && r < 0.08 + d * 0.16 && i < 3) kind = "firecracker";
    else if (r > 0.975) kind = "golden";
    else if (r > 0.955 && s.slow <= 0) kind = "lotus";
    const x = 80 + rand(s) * (W - 160);
    // Aim up and back towards the middle, high enough to clear most of the field.
    const peak = H * (0.12 + rand(s) * 0.3);
    const vy = -Math.sqrt(2 * GRAVITY * (H + 40 - peak));
    const vx = (W / 2 - x) * (0.35 + rand(s) * 0.5) + (rand(s) - 0.5) * 120;
    s.items.push({ id: s.nextId++, kind, x, y: H + 40 + i * 12, vx, vy, a: rand(s) * Math.PI * 2, spin: (rand(s) - 0.5) * 6, cut: false });
  }
  s.events.push({ type: "throw", n });
  s.nextThrow = Math.max(0.75, 1.9 - d * 1.05) * (0.8 + rand(s) * 0.4);
}

/** Whether segment (x1,y1)-(x2,y2) passes within r of (cx,cy). */
export function hits(x1: number, y1: number, x2: number, y2: number, cx: number, cy: number, r: number): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / len2)) : 0;
  const px = x1 + dx * t - cx;
  const py = y1 + dy * t - cy;
  return px * px + py * py <= r * r;
}

function endCombo(s: State) {
  const c = s.combo;
  if (c.count >= 3) {
    const bonus = c.count * (s.double > 0 ? 2 : 1);
    s.score += bonus;
    s.events.push({ type: "combo", count: c.count, bonus, x: c.x, y: c.y });
  }
  s.combo = { stroke: 0, count: 0, last: -9, x: 0, y: 0 };
}

function gameOver(s: State) {
  if (s.phase === "over") return;
  endCombo(s);
  s.phase = "over";
  s.events.push({ type: "over" });
}

export function step(s: State, input: Input): void {
  if (s.phase === "over") return;
  // The lotus slows the world (not the blade).
  const dt = STEP * (s.slow > 0 ? 0.45 : 1);
  s.time += dt;
  s.slow = Math.max(0, s.slow - STEP);
  s.double = Math.max(0, s.double - STEP);

  s.nextThrow -= dt;
  if (s.nextThrow <= 0 && !(s.style === "zen" && timeLeft(s) < 1.2)) throwWave(s);

  for (const it of s.items) {
    it.vy += GRAVITY * dt;
    it.x += it.vx * dt;
    it.y += it.vy * dt;
    it.a += it.spin * dt;
  }

  // Combos end when the swipe ends or pauses.
  if (s.combo.stroke && (input.stroke !== s.combo.stroke || s.time - s.combo.last > COMBO_GAP)) endCombo(s);

  // Slicing.
  for (const [x1, y1, x2, y2] of input.cuts) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    for (const it of s.items) {
      if (it.cut || it.y > H + 30) continue;
      if (!hits(x1, y1, x2, y2, it.x, it.y, KINDS[it.kind].r)) continue;
      it.cut = true;
      if (it.kind === "firecracker") {
        s.events.push({ type: "boom", x: it.x, y: it.y });
        if (s.style === "classic") {
          s.lives = 0;
          gameOver(s);
          return;
        }
        continue;
      }
      const points = KINDS[it.kind].points * (s.double > 0 ? 2 : 1);
      s.score += points;
      s.sliced++;
      s.events.push({ type: "slice", id: it.id, kind: it.kind, x: it.x, y: it.y, angle, vx: it.vx, vy: it.vy, points });
      if (it.kind === "lotus") {
        s.slow = SLOW_TIME;
        s.events.push({ type: "slow" });
      }
      if (it.kind === "golden") {
        s.double = DOUBLE_TIME;
        s.events.push({ type: "double" });
      }
      if (input.stroke) {
        if (s.combo.stroke !== input.stroke) s.combo = { stroke: input.stroke, count: 0, last: s.time, x: it.x, y: it.y };
        s.combo.count++;
        s.combo.last = s.time;
        s.combo.x = it.x;
        s.combo.y = it.y;
      }
    }
  }

  // Fallen: fruit that drops uncut costs a life in Classic.
  const kept: Item[] = [];
  for (const it of s.items) {
    if (it.y > H + 80 && it.vy > 0) {
      if (!it.cut && it.kind !== "firecracker") {
        s.events.push({ type: "drop", kind: it.kind, x: it.x });
        if (s.style === "classic") s.lives = Math.max(0, s.lives - 1);
      }
      continue;
    }
    if (!it.cut) kept.push(it);
  }
  s.items = kept;
  s.best = Math.max(s.best, s.score);

  if (s.style === "classic" && s.lives <= 0) gameOver(s);
  if (s.style === "zen" && timeLeft(s) <= 0) gameOver(s);
}

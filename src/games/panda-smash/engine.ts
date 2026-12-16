/**
 * Panda Smash: a brick breaker with a panda twist (our own rules, levels and
 * art). Plain TypeScript: no React, no browser APIs.
 *
 * `step` advances the game by STEP seconds and updates the state it is given
 * in place (it runs 120 times a second); nothing else is touched. Randomness
 * (power-up drops) comes from a seeded generator in the state.
 */
import { COLS, LEVELS } from "./levels";

export const W = 640;
export const H = 800;
export const STEP = 1 / 120;

export const MARGIN = 16;
export const BRICK_W = (W - MARGIN * 2) / COLS;
export const BRICK_H = 26;
export const TOP = 84;
export const BALL_R = 9;
export const PADDLE_Y = H - 64;
export const PADDLE_H = 16;
const PADDLE_W = 96;
const WIDE_W = 150;
const KEY_SPEED = 900; // px/s for keyboard moves
const MAX_ANGLE = (62 * Math.PI) / 180;
const MAX_BALLS = 8;
export const START_LIVES = 3;
const MAX_LIVES = 7;
const DROP_SPEED = 150;
const DROP_CHANCE = 0.13;
export const POWER_TIME = 15;
const SLOW_TIME = 10;
const CLEAR_PAUSE = 2.2;

export type BrickColor = "1" | "2" | "3" | "4" | "k" | "w";
export type BrickKind = "normal" | "tough" | "bamboo";
export type PowerKind = "wide" | "multi" | "slow" | "sticky" | "life";
export const POWER_KINDS: PowerKind[] = [
  "wide",
  "multi",
  "slow",
  "sticky",
  "life",
];
const POWER_WEIGHTS: Record<PowerKind, number> = {
  wide: 25,
  multi: 22,
  slow: 20,
  sticky: 18,
  life: 8,
};

export interface Brick {
  id: number;
  x: number;
  y: number;
  kind: BrickKind;
  color: BrickColor;
  hp: number;
  maxHp: number;
  gift: boolean;
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Resting on the paddle (before a serve, or caught by the sticky paddle). */
  stuck: boolean;
  /** Where on the paddle it rests, from the paddle's centre. */
  offset: number;
}

export interface Drop {
  id: number;
  x: number;
  y: number;
  kind: PowerKind;
}

export interface Input {
  /** Where the pointer wants the paddle's centre, in field units (null: no pointer). */
  target: number | null;
  left: boolean;
  right: boolean;
  /** Launch held (Space, a click or a tap). */
  launch: boolean;
}
export const NO_INPUT: Input = {
  target: null,
  left: false,
  right: false,
  launch: false,
};

export type GameEvent =
  | {
      type: "brick";
      x: number;
      y: number;
      color: BrickColor;
      kind: BrickKind;
      broke: boolean;
      points: number;
    }
  | { type: "bamboo"; x: number; y: number }
  | { type: "paddle"; x: number }
  | { type: "wall" }
  | { type: "launch" }
  | { type: "drop"; kind: PowerKind }
  | { type: "power"; kind: PowerKind; x: number; y: number }
  | { type: "lost"; x: number; livesLeft: number }
  | { type: "clear"; level: number }
  | { type: "level"; level: number; loop: number }
  | { type: "over" };

export interface State {
  /** 0-based index into LEVELS. */
  level: number;
  /** How many times all 15 levels were cleared (each loop is faster). */
  loop: number;
  phase: "play" | "clear" | "over";
  score: number;
  lives: number;
  paddle: { x: number; w: number };
  balls: Ball[];
  bricks: Brick[];
  drops: Drop[];
  /** Seconds left on timed power-ups. */
  timers: { wide: number; slow: number; sticky: number };
  /** Ball speed in px/s before the slow power-up; grows with each paddle hit. */
  speed: number;
  clearIn: number;
  /** Launch was held last step (a launch needs a fresh press). */
  launchHeld: boolean;
  /** Seconds a served ball has waited on the paddle. */
  serveWait: number;
  rng: number;
  nextId: number;
  time: number;
  /** Filled by `step`, read and cleared by the caller. */
  events: GameEvent[];
}

/* ---------------- helpers ---------------- */

function random(s: State) {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

export function baseSpeed(level: number, loop: number) {
  return Math.min(340 + level * 9 + loop * 60, 620);
}
const maxSpeed = (s: State) => baseSpeed(s.level, s.loop) * 1.45;

export const isBreakable = (b: Brick) => b.kind !== "bamboo";
export const bricksLeft = (s: State) => s.bricks.filter(isBreakable).length;

/** Bricks for a level, laid out on the grid. */
export function buildBricks(level: number, startId = 1): Brick[] {
  const rows = LEVELS[level % LEVELS.length].rows;
  const bricks: Brick[] = [];
  let id = startId;
  rows.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      if (ch === ".") return;
      const x = MARGIN + c * BRICK_W;
      const y = TOP + r * BRICK_H;
      const base = { id: id++, x, y, gift: false };
      if (ch === "x")
        bricks.push({
          ...base,
          kind: "bamboo",
          color: "3",
          hp: Infinity,
          maxHp: Infinity,
        });
      else if (ch === "t")
        bricks.push({ ...base, kind: "tough", color: "4", hp: 2, maxHp: 2 });
      else if (ch === "T")
        bricks.push({ ...base, kind: "tough", color: "2", hp: 3, maxHp: 3 });
      else if (ch === "*")
        bricks.push({
          ...base,
          kind: "normal",
          color: "1",
          hp: 1,
          maxHp: 1,
          gift: true,
        });
      else
        bricks.push({
          ...base,
          kind: "normal",
          color: ch as BrickColor,
          hp: 1,
          maxHp: 1,
        });
    });
  });
  return bricks;
}

function servedBall(s: State): Ball {
  return {
    x: s.paddle.x,
    y: PADDLE_Y - BALL_R,
    vx: 0,
    vy: 0,
    stuck: true,
    offset: 0,
  };
}

export function newGame(seed: number, level = 0): State {
  const s: State = {
    level,
    loop: 0,
    phase: "play",
    score: 0,
    lives: START_LIVES,
    paddle: { x: W / 2, w: PADDLE_W },
    balls: [],
    bricks: [],
    drops: [],
    timers: { wide: 0, slow: 0, sticky: 0 },
    speed: baseSpeed(level, 0),
    clearIn: 0,
    launchHeld: true,
    serveWait: 0,
    rng: seed | 0,
    nextId: 1,
    time: 0,
    events: [],
  };
  startLevel(s);
  return s;
}

function startLevel(s: State) {
  s.bricks = buildBricks(s.level, s.nextId);
  s.nextId += s.bricks.length;
  s.drops = [];
  s.timers = { wide: 0, slow: 0, sticky: 0 };
  s.paddle = { x: W / 2, w: PADDLE_W };
  s.speed = baseSpeed(s.level, s.loop);
  s.balls = [servedBall(s)];
  s.serveWait = 0;
  s.phase = "play";
  s.events.push({ type: "level", level: s.level, loop: s.loop });
}

/* ---------------- the step ---------------- */

export function step(s: State, input: Input) {
  const dt = STEP;
  s.time += dt;
  if (s.phase === "over") return;
  if (s.phase === "clear") {
    s.clearIn -= dt;
    if (s.clearIn <= 0) {
      s.level += 1;
      if (s.level >= LEVELS.length) {
        s.level = 0;
        s.loop += 1;
      }
      startLevel(s);
    }
    return;
  }

  // Timers.
  s.timers.wide = Math.max(0, s.timers.wide - dt);
  s.timers.slow = Math.max(0, s.timers.slow - dt);
  s.timers.sticky = Math.max(0, s.timers.sticky - dt);
  const wantW = s.timers.wide > 0 ? WIDE_W : PADDLE_W;
  s.paddle.w += clamp(wantW - s.paddle.w, -300 * dt, 300 * dt);
  if (s.timers.sticky <= 0)
    for (const b of s.balls)
      if (b.stuck && s.balls.length > 0 && b.vy !== 0) release(s, b);

  // Paddle.
  const half = s.paddle.w / 2;
  if (input.target !== null) s.paddle.x = input.target;
  if (input.left) s.paddle.x -= KEY_SPEED * dt;
  if (input.right) s.paddle.x += KEY_SPEED * dt;
  s.paddle.x = clamp(s.paddle.x, half + 4, W - half - 4);

  // Launch on a fresh press, or by itself after a while.
  const press = input.launch && !s.launchHeld;
  s.launchHeld = input.launch;
  const waiting = s.balls.some((b) => b.stuck);
  s.serveWait = waiting ? s.serveWait + dt : 0;
  for (const b of s.balls) {
    if (!b.stuck) continue;
    b.x = clamp(s.paddle.x + b.offset, BALL_R, W - BALL_R);
    b.y = PADDLE_Y - BALL_R;
    if (press || s.serveWait > 6) release(s, b);
  }

  // Balls, in small sub-steps so they never skip through a brick.
  const factor = s.timers.slow > 0 ? 0.62 : 1;
  for (const b of [...s.balls]) {
    if (b.stuck) continue;
    const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1;
    // Keep every ball at the current speed.
    const want = s.speed * factor;
    b.vx = (b.vx / sp) * want;
    b.vy = (b.vy / sp) * want;
    const subs = Math.max(1, Math.ceil((want * dt) / 3));
    const h = dt / subs;
    for (let i = 0; i < subs; i++) {
      b.x += b.vx * h;
      b.y += b.vy * h;
      if (walls(s, b) || paddle(s, b) || bricks(s, b)) {
        // one bounce per sub-step
      }
      if (b.stuck) break;
    }
    if (b.y - BALL_R > H) s.balls = s.balls.filter((x) => x !== b);
  }

  // Power-ups falling.
  for (const d of s.drops) d.y += DROP_SPEED * dt;
  for (const d of [...s.drops]) {
    const caught =
      d.y + 10 >= PADDLE_Y &&
      d.y - 10 <= PADDLE_Y + PADDLE_H &&
      Math.abs(d.x - s.paddle.x) <= s.paddle.w / 2 + 14;
    if (caught) {
      s.drops = s.drops.filter((x) => x !== d);
      applyPower(s, d.kind);
      s.events.push({ type: "power", kind: d.kind, x: d.x, y: PADDLE_Y });
    } else if (d.y > H + 20) s.drops = s.drops.filter((x) => x !== d);
  }

  // Lost the last ball.
  if (s.balls.length === 0) {
    s.lives -= 1;
    s.events.push({ type: "lost", x: s.paddle.x, livesLeft: s.lives });
    if (s.lives <= 0) {
      s.phase = "over";
      s.events.push({ type: "over" });
      return;
    }
    s.drops = [];
    s.timers = { wide: 0, slow: 0, sticky: 0 };
    s.paddle.w = PADDLE_W;
    s.speed = baseSpeed(s.level, s.loop);
    s.balls = [servedBall(s)];
    s.launchHeld = true;
  }

  if (bricksLeft(s) === 0) {
    s.phase = "clear";
    s.clearIn = CLEAR_PAUSE;
    const bonus = 1000 + s.lives * 200;
    s.score += bonus;
    s.balls = [];
    s.drops = [];
    s.events.push({ type: "clear", level: s.level });
  }
}

function release(s: State, b: Ball) {
  b.stuck = false;
  // Aim by where it sits on the paddle; a straight serve leans a little.
  const t =
    b.offset === 0
      ? (random(s) - 0.5) * 0.5
      : clamp(b.offset / (s.paddle.w / 2), -1, 1);
  const a = t * MAX_ANGLE * 0.8;
  b.vx = Math.sin(a) * s.speed;
  b.vy = -Math.cos(a) * s.speed;
  b.y = PADDLE_Y - BALL_R - 1;
  s.events.push({ type: "launch" });
}

function walls(s: State, b: Ball) {
  let hit = false;
  if (b.x < BALL_R) {
    b.x = BALL_R;
    b.vx = Math.abs(b.vx);
    hit = true;
  } else if (b.x > W - BALL_R) {
    b.x = W - BALL_R;
    b.vx = -Math.abs(b.vx);
    hit = true;
  }
  if (b.y < BALL_R) {
    b.y = BALL_R;
    b.vy = Math.abs(b.vy);
    hit = true;
  }
  // Never let a ball settle into a flat path.
  if (hit) {
    if (Math.abs(b.vy) < s.speed * 0.2)
      b.vy = (b.vy < 0 ? -1 : 1) * s.speed * 0.2;
    s.events.push({ type: "wall" });
  }
  return hit;
}

function paddle(s: State, b: Ball) {
  if (b.vy <= 0) return false;
  const half = s.paddle.w / 2;
  if (b.y + BALL_R < PADDLE_Y || b.y - BALL_R > PADDLE_Y + PADDLE_H)
    return false;
  if (b.x < s.paddle.x - half - BALL_R || b.x > s.paddle.x + half + BALL_R)
    return false;
  // Only from above (a ball already past the top edge is lost).
  if (b.y > PADDLE_Y + PADDLE_H / 2) return false;
  const t = clamp((b.x - s.paddle.x) / half, -1, 1);
  const a = t * MAX_ANGLE;
  s.speed = Math.min(s.speed + 4, maxSpeed(s));
  b.vx = Math.sin(a) * s.speed;
  b.vy = -Math.cos(a) * s.speed;
  b.y = PADDLE_Y - BALL_R;
  s.events.push({ type: "paddle", x: b.x });
  if (s.timers.sticky > 0) {
    b.stuck = true;
    b.offset = clamp(b.x - s.paddle.x, -half + BALL_R, half - BALL_R);
  }
  return true;
}

function bricks(s: State, b: Ball) {
  for (const brick of s.bricks) {
    const cx = clamp(b.x, brick.x, brick.x + BRICK_W);
    const cy = clamp(b.y, brick.y, brick.y + BRICK_H);
    let dx = b.x - cx;
    let dy = b.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= BALL_R * BALL_R) continue;
    // Which way to bounce: from the nearest face (or corner).
    if (d2 === 0) {
      const left = b.x - brick.x;
      const right = brick.x + BRICK_W - b.x;
      const top = b.y - brick.y;
      const bottom = brick.y + BRICK_H - b.y;
      const m = Math.min(left, right, top, bottom);
      dx = m === left ? -1 : m === right ? 1 : 0;
      dy = m === top ? -1 : m === bottom ? 1 : 0;
    }
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = dx / len;
    const ny = dy / len;
    const dot = b.vx * nx + b.vy * ny;
    if (dot < 0) {
      b.vx -= 2 * dot * nx;
      b.vy -= 2 * dot * ny;
    }
    const push = BALL_R - Math.sqrt(d2) + 0.5;
    b.x += nx * push;
    b.y += ny * push;
    if (Math.abs(b.vy) < s.speed * 0.2)
      b.vy = (b.vy < 0 ? -1 : 1) * s.speed * 0.2;
    hitBrick(s, brick);
    return true;
  }
  return false;
}

function hitBrick(s: State, brick: Brick) {
  const cx = brick.x + BRICK_W / 2;
  const cy = brick.y + BRICK_H / 2;
  if (brick.kind === "bamboo") {
    s.events.push({ type: "bamboo", x: cx, y: cy });
    return;
  }
  brick.hp -= 1;
  const broke = brick.hp <= 0;
  const points = broke ? (brick.maxHp === 1 ? 50 : brick.maxHp * 50) : 20;
  s.score += points;
  s.events.push({
    type: "brick",
    x: cx,
    y: cy,
    color: brick.color,
    kind: brick.kind,
    broke,
    points,
  });
  if (!broke) return;
  s.bricks = s.bricks.filter((b) => b !== brick);
  if (brick.gift || random(s) < DROP_CHANCE) {
    const kind = pickPower(s);
    s.drops.push({ id: s.nextId++, x: cx, y: cy, kind });
    s.events.push({ type: "drop", kind });
  }
}

function pickPower(s: State): PowerKind {
  const total = POWER_KINDS.reduce((n, k) => n + POWER_WEIGHTS[k], 0);
  let r = random(s) * total;
  for (const k of POWER_KINDS) {
    r -= POWER_WEIGHTS[k];
    if (r < 0) return k;
  }
  return "wide";
}

export function applyPower(s: State, kind: PowerKind) {
  s.score += 100;
  switch (kind) {
    case "wide":
      s.timers.wide = POWER_TIME;
      break;
    case "slow":
      s.timers.slow = SLOW_TIME;
      break;
    case "sticky":
      s.timers.sticky = POWER_TIME;
      break;
    case "life":
      s.lives = Math.min(s.lives + 1, MAX_LIVES);
      break;
    case "multi": {
      const moving = s.balls.filter((b) => !b.stuck);
      for (const b of s.balls) if (b.stuck) release(s, b);
      const from = [...(moving.length ? moving : s.balls)];
      for (const b of from) {
        for (const turn of [-0.35, 0.35]) {
          if (s.balls.length >= MAX_BALLS) break;
          const cos = Math.cos(turn);
          const sin = Math.sin(turn);
          const vx = b.vx * cos - b.vy * sin;
          let vy = b.vx * sin + b.vy * cos;
          if (Math.abs(vy) < s.speed * 0.25)
            vy = (vy < 0 ? -1 : 1) * s.speed * 0.25;
          s.balls.push({ x: b.x, y: b.y, vx, vy, stuck: false, offset: 0 });
        }
      }
      break;
    }
  }
}

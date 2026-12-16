/**
 * Panda Train: Snake with a line of baby pandas (our own rules and art).
 * Plain TypeScript: no React, no browser APIs.
 *
 * The train moves one cell per `interval` seconds. `update` adds time and
 * makes the moves that are due, updating the state it is given in place (it
 * runs every frame); nothing else is touched. `prev` keeps where every panda
 * was before the last move, so the board can glide them between cells.
 * Turns are queued (up to two), so quick presses are never lost.
 */

export const COLS = 18;
export const ROWS = 18;

export type Dir = "up" | "down" | "left" | "right";
export type Speed = "chill" | "normal" | "fast";
export const SPEEDS: Speed[] = ["chill", "normal", "fast"];
export const SPEED_LABEL: Record<Speed, string> = {
  chill: "Chill",
  normal: "Normal",
  fast: "Fast",
};
/** Seconds per move at the start, by speed. */
const BASE_INTERVAL: Record<Speed, number> = {
  chill: 0.17,
  normal: 0.125,
  fast: 0.088,
};
/** The train speeds up as it grows, down to this share of the start interval. */
const FASTEST = 0.68;
const SLOW_FACTOR = 1.55;
const SLOW_MOVES = 45;
const BONUS_MOVES = 40;
const STAGE_EVERY = 8;
const MAX_STAGE = 6;
const MAX_QUEUE = 2;

export const POINTS = { food: 10, gold: 50, slow: 20 } as const;

export interface Cell {
  x: number;
  y: number;
}

export type BonusKind = "gold" | "slow";

export interface Bonus extends Cell {
  kind: BonusKind;
  /** Moves left before it disappears. */
  movesLeft: number;
}

export type TrainEvent =
  | {
      type: "eat";
      x: number;
      y: number;
      kind: "food" | BonusKind;
      points: number;
    }
  | { type: "bonus"; kind: BonusKind }
  | { type: "bonusGone" }
  | { type: "stage"; stage: number }
  | { type: "crash"; x: number; y: number; into: "wall" | "self" | "rock" }
  | { type: "turn" };

export interface State {
  speed: Speed;
  phase: "ready" | "play" | "over";
  /** Head first. */
  train: Cell[];
  /** Where each panda was before the last move (same length as train). */
  prev: Cell[];
  dir: Dir;
  queue: Dir[];
  food: Cell;
  bonus: Bonus | null;
  rocks: Cell[];
  score: number;
  eaten: number;
  stage: number;
  /** Cells still to grow. */
  grow: number;
  /** Moves of slow motion left. */
  slowMoves: number;
  /** Time since the last move. */
  acc: number;
  moves: number;
  rng: number;
  /** Filled by `update`, read and cleared by the caller. */
  events: TrainEvent[];
}

const STEP: Record<Dir, Cell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};
const OPPOSITE: Record<Dir, Dir> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

function random(s: State) {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
const inside = (c: Cell) => c.x >= 0 && c.y >= 0 && c.x < COLS && c.y < ROWS;

export function newGame(seed: number, speed: Speed = "normal"): State {
  const y = Math.floor(ROWS / 2);
  const train = [
    { x: 6, y },
    { x: 5, y },
    { x: 4, y },
  ];
  const s: State = {
    speed,
    phase: "ready",
    train,
    prev: train.map((c) => ({ ...c })),
    dir: "right",
    queue: [],
    food: { x: 12, y },
    bonus: null,
    rocks: [],
    score: 0,
    eaten: 0,
    stage: 0,
    grow: 0,
    slowMoves: 0,
    acc: 0,
    moves: 0,
    rng: seed | 0,
    events: [],
  };
  return s;
}

/** Seconds per move right now. */
export function interval(s: State) {
  const base = BASE_INTERVAL[s.speed];
  const speedUp = Math.max(FASTEST, 1 - s.eaten * 0.012);
  return base * speedUp * (s.slowMoves > 0 ? SLOW_FACTOR : 1);
}

/**
 * Ask to turn. Turns queue up (so two quick presses make a U-turn around a
 * corner), but a turn straight back into the train is ignored.
 * The first turn also starts the game.
 */
export function turn(s: State, dir: Dir) {
  if (s.phase === "over") return;
  const last = s.queue.length ? s.queue[s.queue.length - 1] : s.dir;
  if (dir === last || dir === OPPOSITE[last] || s.queue.length >= MAX_QUEUE) {
    if (s.phase === "ready" && dir !== OPPOSITE[s.dir]) s.phase = "play";
    return;
  }
  s.queue.push(dir);
  if (s.phase === "ready") s.phase = "play";
  s.events.push({ type: "turn" });
}

/** Add time; make any moves that are due. */
export function update(s: State, dt: number) {
  if (s.phase !== "play") return;
  s.acc += dt;
  let guard = 0;
  while (s.phase === "play" && s.acc >= interval(s) && guard++ < 4) {
    s.acc -= interval(s);
    move(s);
  }
  if (guard >= 4) s.acc = 0;
}

/** How far the train is between its last cell and the next (0–1), for gliding. */
export function progress(s: State) {
  if (s.phase !== "play") return 1;
  return Math.min(1, s.acc / interval(s));
}

export function move(s: State) {
  if (s.queue.length) s.dir = s.queue.shift()!;
  const head = s.train[0];
  const next = { x: head.x + STEP[s.dir].x, y: head.y + STEP[s.dir].y };
  s.moves += 1;

  // The tail moves out of the way this move unless the train is growing.
  const body = s.grow > 0 ? s.train : s.train.slice(0, -1);
  const into = !inside(next)
    ? "wall"
    : body.some((c) => same(c, next))
      ? "self"
      : s.rocks.some((c) => same(c, next))
        ? "rock"
        : null;
  if (into) {
    s.phase = "over";
    s.prev = s.train.map((c) => ({ ...c }));
    s.events.push({ type: "crash", x: next.x, y: next.y, into });
    return;
  }

  s.prev = s.train.map((c) => ({ ...c }));
  s.train = [next, ...s.train];
  if (s.grow > 0) {
    s.grow -= 1;
    // The new last panda appears where the old last one was.
    s.prev = [...s.prev, s.prev[s.prev.length - 1]];
  } else s.train.pop();
  if (s.slowMoves > 0) s.slowMoves -= 1;

  if (same(next, s.food)) {
    s.score += POINTS.food;
    s.eaten += 1;
    s.grow += 1;
    s.events.push({
      type: "eat",
      x: next.x,
      y: next.y,
      kind: "food",
      points: POINTS.food,
    });
    if (s.eaten % STAGE_EVERY === 0 && s.stage < MAX_STAGE) addStage(s);
    s.food = freeCell(s) ?? s.food;
    if (!s.bonus && s.eaten % 5 === 0) spawnBonus(s);
  } else if (s.bonus && same(next, s.bonus)) {
    const kind = s.bonus.kind;
    const points = POINTS[kind];
    s.score += points;
    if (kind === "gold") s.grow += 2;
    else s.slowMoves = SLOW_MOVES;
    s.events.push({ type: "eat", x: next.x, y: next.y, kind, points });
    s.bonus = null;
  }

  if (s.bonus) {
    s.bonus.movesLeft -= 1;
    if (s.bonus.movesLeft <= 0) {
      s.bonus = null;
      s.events.push({ type: "bonusGone" });
    }
  }
}

/** A free cell, not too close to the head (for food, bonuses and rocks). */
export function freeCell(s: State, minFromHead = 0): Cell | null {
  const head = s.train[0];
  const taken = (c: Cell) =>
    s.train.some((t) => same(t, c)) ||
    s.rocks.some((r) => same(r, c)) ||
    same(s.food, c) ||
    (s.bonus !== null && same(s.bonus, c)) ||
    Math.abs(c.x - head.x) + Math.abs(c.y - head.y) < minFromHead;
  for (let tries = 0; tries < 200; tries++) {
    const c = {
      x: Math.floor(random(s) * COLS),
      y: Math.floor(random(s) * ROWS),
    };
    if (!taken(c)) return c;
  }
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) if (!taken({ x, y })) return { x, y };
  return null;
}

function spawnBonus(s: State) {
  const at = freeCell(s, 3);
  if (!at) return;
  const kind: BonusKind = random(s) < 0.65 ? "gold" : "slow";
  s.bonus = { ...at, kind, movesLeft: BONUS_MOVES };
  s.events.push({ type: "bonus", kind });
}

/** More rocks: a small clump, never in front of the train or boxing in a cell. */
function addStage(s: State) {
  s.stage += 1;
  const head = s.train[0];
  const ahead = (c: Cell) => {
    for (let k = 1; k <= 4; k++)
      if (
        same(c, {
          x: head.x + STEP[s.dir].x * k,
          y: head.y + STEP[s.dir].y * k,
        })
      )
        return true;
    return false;
  };
  const shapes: Cell[][] = [
    [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ],
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
    ],
    [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ],
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: 2 },
    ],
    [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ],
  ];
  for (let clump = 0; clump < 2; clump++) {
    for (let tries = 0; tries < 60; tries++) {
      const at = freeCell(s, 4);
      if (!at) return;
      const shape = shapes[Math.floor(random(s) * shapes.length)];
      const cells = shape.map((d) => ({ x: at.x + d.x, y: at.y + d.y }));
      // Keep rocks off the edges so the fence lane stays open.
      const ok = cells.every(
        (c) =>
          c.x >= 1 &&
          c.y >= 1 &&
          c.x < COLS - 1 &&
          c.y < ROWS - 1 &&
          !ahead(c) &&
          !s.train.some((t) => same(t, c)) &&
          !s.rocks.some((r) => Math.abs(r.x - c.x) + Math.abs(r.y - c.y) < 2) &&
          !same(c, s.food) &&
          !(s.bonus && same(c, s.bonus)),
      );
      if (ok) {
        s.rocks.push(...cells);
        break;
      }
    }
  }
  s.events.push({ type: "stage", stage: s.stage });
}

/**
 * Panda Bot for Panda Tanks. Plain TypeScript. Each think it looks for a
 * shot that reaches the rival tank (straight, or off one or two walls on
 * harder levels) by simulating the shell; if it has one it turns to it and
 * fires, otherwise it drives towards the rival along a path through the
 * courtyard. It also backs away from shells that are about to hit it.
 */
import { CELL, COLS, IDLE, MAX_SHELLS, ROWS, SAFE_TIME, SHELL_R, SHELL_SPEED, STEP, TANK_R, moveShell, muzzle, wallAt, type Input, type Seat, type State } from "./engine";

export type BotLevel = "easy" | "medium" | "hard";

const LEVEL = {
  easy: { bounces: 0, angles: 24, error: 0.09, think: 14, dodge: 0, aimTol: 0.07, holdFire: 0.55 },
  medium: { bounces: 1, angles: 48, error: 0.035, think: 8, dodge: 0.6, aimTol: 0.045, holdFire: 0.25 },
  hard: { bounces: 2, angles: 96, error: 0.012, think: 4, dodge: 1, aimTol: 0.03, holdFire: 0 },
} as const;

export interface BotMemory {
  tick: number;
  aim: number | null;
  /** Small random aim error this think. */
  wobble: number;
  waypoint: { x: number; y: number } | null;
  rng: number;
  /** Shots fired since it last moved; after a few misses it drives somewhere new for a while. */
  shots: number;
  relocate: number;
  detour: { x: number; y: number } | null;
}
export const newBotMemory = (seed = 1): BotMemory => ({ tick: 0, aim: null, wobble: 0, waypoint: null, rng: seed >>> 0 || 1, shots: 0, relocate: 0, detour: null });

function rand(m: BotMemory) {
  m.rng = (m.rng + 0x6d2b79f5) >>> 0;
  let t = m.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Follows a shell fired at `angle` from `seat`'s muzzle; true if it reaches the rival before itself or fading out. */
export function shotHits(s: State, seat: Seat, angle: number, maxBounces: number, maxTime = 2.6): boolean {
  const me = s.tanks[seat];
  const them = s.tanks[seat === 0 ? 1 : 0];
  const m = muzzle({ ...me, a: angle });
  const sh = { x: m.x, y: m.y, vx: Math.cos(angle) * SHELL_SPEED, vy: Math.sin(angle) * SHELL_SPEED };
  let bounces = 0;
  for (let t = 0; t < maxTime; t += STEP * 2) {
    if (moveShell(s.map, sh, STEP * 2)) {
      bounces++;
      if (bounces > maxBounces) return false;
    }
    if (Math.hypot(sh.x - them.x, sh.y - them.y) < TANK_R + SHELL_R + 2) return true;
    if (t > SAFE_TIME && Math.hypot(sh.x - me.x, sh.y - me.y) < TANK_R + SHELL_R + 6) return false;
  }
  return false;
}

/** The next cell centre on a shortest path from one point to another (breadth-first over open cells). */
function nextStep(s: State, from: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number } | null {
  const start = Math.floor(from.y / CELL) * COLS + Math.floor(from.x / CELL);
  const goal = Math.floor(to.y / CELL) * COLS + Math.floor(to.x / CELL);
  if (start === goal) return null;
  const prev = new Int32Array(COLS * ROWS).fill(-2);
  prev[start] = -1;
  const queue = [start];
  while (queue.length) {
    const c = queue.shift()!;
    if (c === goal) break;
    const cx = c % COLS;
    const cy = Math.floor(c / COLS);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (wallAt(s.map, nx, ny)) continue;
      const n = ny * COLS + nx;
      if (prev[n] !== -2) continue;
      prev[n] = c;
      queue.push(n);
    }
  }
  if (prev[goal] === -2) return null;
  let c = goal;
  while (prev[c] !== start && prev[c] >= 0) c = prev[c];
  return { x: ((c % COLS) + 0.5) * CELL, y: (Math.floor(c / COLS) + 0.5) * CELL };
}

/** The bot's controls for this step. */
export function botInput(s: State, seat: Seat, level: BotLevel, m: BotMemory): Input {
  const me = s.tanks[seat];
  const them = s.tanks[seat === 0 ? 1 : 0];
  if (s.phase !== "play" || !me.alive) return IDLE;
  const L = LEVEL[level];
  m.tick++;

  // Danger: a rival (or own) shell about to pass close by.
  if (L.dodge > 0) {
    for (const sh of s.shells) {
      if (sh.owner === seat && sh.age < 0.4) continue;
      const p = { ...sh };
      for (let t = 0; t < 0.45; t += STEP * 3) {
        moveShell(s.map, p, STEP * 3);
        if (Math.hypot(p.x - me.x, p.y - me.y) < TANK_R + 12) {
          if (rand(m) > L.dodge) break;
          // Drive across the shell's path: whichever way along our facing moves away from it.
          const side = Math.cos(me.a) * (me.x - p.x) + Math.sin(me.a) * (me.y - p.y);
          return { ...IDLE, up: side >= 0, down: side < 0 };
        }
      }
    }
  }

  // After several shots without a hit, drive to another spot for a moment.
  if (m.relocate > 0) {
    m.relocate--;
    if (m.tick % 10 === 1 && m.detour) m.waypoint = nextStep(s, me, m.detour);
    const goal = m.waypoint ?? m.detour ?? them;
    const want = wrap(Math.atan2(goal.y - me.y, goal.x - me.x) - me.a);
    return { ...IDLE, left: want < -0.15, right: want > 0.15, up: Math.abs(want) < 1.1 };
  }
  if (m.shots >= 4) {
    m.shots = 0;
    m.relocate = 50 + Math.floor(rand(m) * 50);
    m.detour = { x: CELL * (2 + rand(m) * (COLS - 4)), y: CELL * (2 + rand(m) * (ROWS - 4)) };
    m.waypoint = nextStep(s, me, m.detour);
  }

  if (m.tick % L.think === 1 || m.aim === null) {
    m.aim = null;
    m.wobble = (rand(m) - 0.5) * 2 * L.error;
    const direct = Math.atan2(them.y - me.y, them.x - me.x);
    if (shotHits(s, seat, direct, 0)) m.aim = direct;
    else if (L.bounces > 0) {
      // Try angles nearest the current facing first, so it turns as little as possible.
      const tries: number[] = [];
      for (let i = 0; i < L.angles; i++) tries.push((i / L.angles) * Math.PI * 2);
      tries.sort((a, b) => Math.abs(wrap(a - me.a)) - Math.abs(wrap(b - me.a)));
      for (const a of tries) {
        if (shotHits(s, seat, a, L.bounces)) {
          m.aim = a;
          break;
        }
      }
    }
    m.waypoint = nextStep(s, me, them);
  }

  const out: Input = { ...IDLE };
  if (m.aim !== null) {
    const want = wrap(m.aim + m.wobble - me.a);
    if (Math.abs(want) > L.aimTol) {
      out.left = want < 0;
      out.right = want > 0;
    } else {
      const mine = s.shells.filter((sh) => sh.owner === seat).length;
      out.fire = mine < MAX_SHELLS - 1 && me.cool <= 0 && rand(m) >= L.holdFire * 0.2;
      if (out.fire) m.shots++;
    }
    return out;
  }
  // No shot: drive towards the rival along the path.
  const goal = m.waypoint ?? them;
  const want = wrap(Math.atan2(goal.y - me.y, goal.x - me.x) - me.a);
  out.left = want < -0.15;
  out.right = want > 0.15;
  out.up = Math.abs(want) < 1.1;
  return out;
}

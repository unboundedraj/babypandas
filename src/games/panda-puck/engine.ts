/**
 * Panda Puck: air hockey on a portrait rink. Each player moves a mallet in
 * their own half (seat 0 at the bottom, seat 1 at the top) and knocks the
 * puck into the other's goal. First to the target wins.
 *
 * Plain TypeScript, fixed 60 Hz steps (state changed in place) with
 * sub-steps so a fast puck never passes through a mallet. Mallets move
 * towards where their player points, at a capped speed, and pass their
 * speed on to the puck when they hit it.
 */

export const W = 400;
export const H = 640;
export const PUCK_R = 15;
export const MALLET_R = 27;
export const GOAL_W = 150;
export const STEP = 1 / 60;
const SUB = 4;
const MAX_PUCK = 1500;
const MAX_MALLET = 1700;
const FRICTION = 0.9965;
const WALL_BOUNCE = 0.88;
const PAUSE = 1.1;
export const TARGETS = [5, 7, 10] as const;
export type Target = (typeof TARGETS)[number];
export type Seat = 0 | 1;

export interface Mallet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where its player is pointing. */
  tx: number;
  ty: number;
}

export type PuckEvent = { type: "hit"; seat: Seat; speed: number } | { type: "wall"; speed: number } | { type: "goal"; seat: Seat } | { type: "over"; winner: Seat };

export interface State {
  puck: { x: number; y: number; vx: number; vy: number };
  mallets: [Mallet, Mallet];
  scores: [number, number];
  target: Target;
  phase: "play" | "goal" | "over";
  /** Who serves next (the one who let the goal in). */
  serve: Seat;
  pause: number;
  winner: Seat | null;
  time: number;
  events: PuckEvent[];
}

const home = (seat: Seat): Mallet => {
  const y = seat === 0 ? H - 90 : 90;
  return { x: W / 2, y, vx: 0, vy: 0, tx: W / 2, ty: y };
};

function place(s: State) {
  s.mallets = [home(0), home(1)];
  s.puck = { x: W / 2, y: s.serve === 0 ? H * 0.62 : H * 0.38, vx: 0, vy: 0 };
}

export function newGame(target: Target = 7, serve: Seat = 0): State {
  const s: State = { puck: { x: 0, y: 0, vx: 0, vy: 0 }, mallets: [home(0), home(1)], scores: [0, 0], target, phase: "play", serve, pause: 0, winner: null, time: 0, events: [] };
  place(s);
  return s;
}

/** Where a seat's mallet may go: its own half, inside the rink. */
export function clampMallet(seat: Seat, x: number, y: number): [number, number] {
  const cx = Math.max(MALLET_R, Math.min(W - MALLET_R, x));
  const lo = seat === 0 ? H / 2 + MALLET_R : MALLET_R;
  const hi = seat === 0 ? H - MALLET_R : H / 2 - MALLET_R;
  return [cx, Math.max(lo, Math.min(hi, y))];
}

/** Sets where a seat's mallet should go. */
export function aim(s: State, seat: Seat, x: number, y: number) {
  const [cx, cy] = clampMallet(seat, x, y);
  s.mallets[seat].tx = cx;
  s.mallets[seat].ty = cy;
}

const inGoalMouth = (x: number) => Math.abs(x - W / 2) < GOAL_W / 2;

export function step(s: State) {
  if (s.phase === "over") return;
  s.time += STEP;
  if (s.phase === "goal") {
    s.pause -= STEP;
    if (s.pause <= 0) {
      place(s);
      s.phase = "play";
    }
    return;
  }
  const dt = STEP / SUB;
  for (let k = 0; k < SUB; k++) {
    // Mallets chase their targets at a capped speed.
    for (const seat of [0, 1] as Seat[]) {
      const m = s.mallets[seat];
      let dx = m.tx - m.x;
      let dy = m.ty - m.y;
      const d = Math.hypot(dx, dy);
      const maxStep = MAX_MALLET * dt;
      if (d > maxStep) {
        dx = (dx / d) * maxStep;
        dy = (dy / d) * maxStep;
      }
      m.vx = dx / dt;
      m.vy = dy / dt;
      const [nx, ny] = clampMallet(seat, m.x + dx, m.y + dy);
      m.x = nx;
      m.y = ny;
    }
    const p = s.puck;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // Side walls.
    if (p.x < PUCK_R) {
      p.x = PUCK_R;
      p.vx = Math.abs(p.vx) * WALL_BOUNCE;
      if (Math.abs(p.vx) > 120) s.events.push({ type: "wall", speed: Math.abs(p.vx) });
    } else if (p.x > W - PUCK_R) {
      p.x = W - PUCK_R;
      p.vx = -Math.abs(p.vx) * WALL_BOUNCE;
      if (Math.abs(p.vx) > 120) s.events.push({ type: "wall", speed: Math.abs(p.vx) });
    }
    // End walls, or a goal through the mouth.
    if (p.y < PUCK_R || p.y > H - PUCK_R) {
      const top = p.y < PUCK_R;
      if (inGoalMouth(p.x)) {
        if (p.y < -PUCK_R || p.y > H + PUCK_R) {
          const scorer: Seat = top ? 0 : 1;
          s.scores[scorer]++;
          s.events.push({ type: "goal", seat: scorer });
          s.serve = top ? 1 : 0;
          if (s.scores[scorer] >= s.target) {
            s.phase = "over";
            s.winner = scorer;
            s.events.push({ type: "over", winner: scorer });
          } else {
            s.phase = "goal";
            s.pause = PAUSE;
          }
          return;
        }
      } else {
        p.y = top ? PUCK_R : H - PUCK_R;
        p.vy = (top ? 1 : -1) * Math.abs(p.vy) * WALL_BOUNCE;
        if (Math.abs(p.vy) > 120) s.events.push({ type: "wall", speed: Math.abs(p.vy) });
      }
    }
    // Mallets hit the puck: bounce off the mallet, plus the mallet's own speed.
    for (const seat of [0, 1] as Seat[]) {
      const m = s.mallets[seat];
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const d = Math.hypot(dx, dy);
      const min = PUCK_R + MALLET_R;
      if (d >= min || d < 1e-6) continue;
      const nx = dx / d;
      const ny = dy / d;
      p.x = m.x + nx * min;
      p.y = m.y + ny * min;
      const rvx = p.vx - m.vx;
      const rvy = p.vy - m.vy;
      const along = rvx * nx + rvy * ny;
      if (along < 0) {
        p.vx -= 1.9 * along * nx;
        p.vy -= 1.9 * along * ny;
        const sp = Math.hypot(p.vx, p.vy);
        s.events.push({ type: "hit", seat, speed: sp });
      }
    }
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > MAX_PUCK) {
      p.vx *= MAX_PUCK / sp;
      p.vy *= MAX_PUCK / sp;
    }
  }
  s.puck.vx *= FRICTION;
  s.puck.vy *= FRICTION;
}

export type BotLevel = "easy" | "medium" | "hard";
const BOT = {
  easy: { speed: 380, reach: 0.5, aimError: 70 },
  medium: { speed: 650, reach: 0.75, aimError: 30 },
  hard: { speed: 1100, reach: 1, aimError: 10 },
} as const;

/**
 * Where the bot (always seat 1, at the top) wants its mallet: guard the goal
 * when the puck is far or heading away, and go in behind the puck to strike
 * it towards the bottom goal when it's in reach.
 */
export function botTarget(s: State, level: BotLevel, wobble = 0): [number, number] {
  const L = BOT[level];
  const p = s.puck;
  const m = s.mallets[1];
  const guard: [number, number] = [W / 2 + (p.x - W / 2) * 0.45, 70];
  if (s.phase !== "play") return guard;
  const inHalf = p.y < H / 2;
  const coming = p.vy < -40;
  if (!inHalf && !coming) return [guard[0], guard[1] + 30];
  if (coming && p.y > H * 0.3) {
    // Meet it on the way: where it will cross a line in front of the goal.
    const lineY = 110;
    const t = (p.y - lineY) / -p.vy;
    let x = p.x + p.vx * t;
    // Fold the bounce off the side walls.
    for (let i = 0; i < 3; i++) x = x < PUCK_R ? 2 * PUCK_R - x : x > W - PUCK_R ? 2 * (W - PUCK_R) - x : x;
    return [x + wobble * L.aimError, lineY];
  }
  // Strike: come from behind the puck, aiming at the bottom goal.
  const goalX = W / 2 + wobble * L.aimError;
  const ax = p.x - goalX;
  const ay = p.y - (H + 40);
  const len = Math.hypot(ax, ay) || 1;
  const behind: [number, number] = [p.x + (ax / len) * (PUCK_R + MALLET_R - 4), p.y + (ay / len) * (PUCK_R + MALLET_R - 4)];
  const near = Math.hypot(m.x - behind[0], m.y - behind[1]) < 26;
  return near ? [p.x - (ax / len) * 40 * L.reach, p.y - (ay / len) * 40 * L.reach] : behind;
}

/** Moves the bot's mallet towards where it wants to be, no faster than its level allows (px/s). */
export function botAim(s: State, level: BotLevel, wobble = 0) {
  const [x, y] = botTarget(s, level, wobble);
  const m = s.mallets[1];
  const dx = x - m.x;
  const dy = y - m.y;
  const d = Math.hypot(dx, dy);
  const reach = BOT[level].speed * STEP;
  const k = d > reach ? reach / d : 1;
  aim(s, 1, m.x + dx * k, m.y + dy * k);
}

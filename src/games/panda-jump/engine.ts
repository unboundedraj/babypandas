/**
 * Panda Jump: a panda bounces up through a misty valley from bamboo pole to
 * bamboo pole (our own game and art). Steer left and right; the panda jumps
 * by itself whenever it lands on a pole. Plain TypeScript: no React, no
 * browser APIs.
 *
 * World coordinates: x across (0..W, wrapping round the sides), y UP (the
 * panda starts at y 0 and the height climbed is the highest y reached). The
 * camera follows the panda up but never down; falling off the bottom of the
 * view ends the run. `step` updates the state it is given in place, 60 times
 * a second. Randomness is seeded (mulberry32), so a seed replays exactly.
 */

export const W = 480;
export const H = 780;
export const STEP = 1 / 60;

export const GRAVITY = 1900;
/** Upward speed after landing on a pole: a jump of about 250 px. */
export const JUMP = 980;
/** A leaf spring sends the panda about 700 px up. */
export const SPRING = 1630;
const COPTER_TIME = 2.6;
const COPTER_RISE = 1150;
/** Half the panda's width and its height, for landing and hits. */
export const PANDA_HALF = 20;
export const PANDA_H = 44;
export const POLE_H = 16;
const MOVE_SPEED = 560;
const MOVE_ACCEL = 4200;
/** Pixels per metre, for the height shown. */
export const PX_PER_M = 40;
export const POINTS = { bao: 25, stomp: 50 } as const;
/** Where the panda sits in the view while climbing (from the bottom). */
const CAMERA_AT = H * 0.45;

export interface Input {
  /** Where the pointer wants the panda (null: no pointer). */
  target: number | null;
  left: boolean;
  right: boolean;
}
export const NO_INPUT: Input = { target: null, left: false, right: false };

export type PoleKind = "bamboo" | "moving" | "crack" | "cloud";
export type Item = "spring" | "copter" | "bao" | null;

export interface Pole {
  id: number;
  kind: PoleKind;
  x: number;
  y: number;
  w: number;
  /** Moving poles: speed (px/s) and how far they swing from `homeX`. */
  vx: number;
  homeX: number;
  range: number;
  /** Something sitting on the pole, placed at `itemX` (offset from the pole's middle). */
  item: Item;
  itemX: number;
  /** Cracked poles break after one bounce; clouds fade once landed on. */
  broken: boolean;
  /** Seconds since it broke or was landed on (for falling and fading). */
  since: number;
  /** A short dip when landed on (0..1), for the look. */
  dip: number;
}

export interface Hornet {
  id: number;
  x: number;
  y: number;
  homeX: number;
  range: number;
  phase: number;
  speed: number;
  /** Knocked out by a stomp: it falls away. */
  out: boolean;
  vy: number;
}

export type JumpEvent =
  | { type: "bounce"; x: number; y: number; kind: PoleKind }
  | { type: "spring"; x: number; y: number }
  | { type: "copter"; x: number; y: number }
  | { type: "crack"; x: number; y: number }
  | { type: "bao"; x: number; y: number }
  | { type: "stomp"; x: number; y: number }
  | { type: "sting"; x: number; y: number }
  | { type: "milestone"; metres: number }
  | { type: "fall" };

export interface Panda {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 1 facing right, -1 left. */
  face: 1 | -1;
  /** Seconds of bamboo-copter flight left. */
  copter: number;
  /** Seconds since the last landing (for squash and stretch). */
  sinceLand: number;
  /** Stung by a hornet: no more steering, just falling. */
  stung: boolean;
}

export interface State {
  seed: number;
  phase: "ready" | "play" | "over";
  time: number;
  panda: Panda;
  poles: Pole[];
  hornets: Hornet[];
  /** The bottom of the view, in world y. */
  camera: number;
  /** The highest y the panda reached. */
  best: number;
  bonus: number;
  /** World y of the highest pole made so far. */
  top: number;
  nextId: number;
  nextMilestone: number;
  events: JumpEvent[];
}

/** mulberry32: a number in [0, 1), advancing the seed in the state. */
function rand(s: State): number {
  s.seed = (s.seed + 0x6d2b79f5) >>> 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const metres = (s: State) => Math.max(0, Math.floor(s.best / PX_PER_M));
export const score = (s: State) => metres(s) + s.bonus;

/** How hard the climb is at this height, 0 at the start to 1 at about 1,500 m. */
export function difficulty(y: number): number {
  return Math.min(1, Math.max(0, y / (PX_PER_M * 1500)));
}

/** The gap between one pole on the climbing path and the next. */
export function pathGap(y: number): number {
  const d = difficulty(y);
  return 96 + d * 114; // up to 210 px: always below a 250 px jump
}

export function newGame(seed: number): State {
  const s: State = {
    seed: seed >>> 0,
    phase: "ready",
    time: 0,
    panda: { x: W / 2, y: POLE_H, vx: 0, vy: 0, face: 1, copter: 0, sinceLand: 1, stung: false },
    poles: [],
    hornets: [],
    camera: -H * 0.12,
    best: 0,
    bonus: 0,
    top: 0,
    nextId: 1,
    nextMilestone: 100,
    events: [],
  };
  // A wide pole to stand on at the start.
  s.poles.push(pole(s, "bamboo", W / 2, 0, 150));
  fill(s);
  return s;
}

function pole(s: State, kind: PoleKind, x: number, y: number, w: number): Pole {
  return { id: s.nextId++, kind, x, y, w, vx: 0, homeX: x, range: 0, item: null, itemX: 0, broken: false, since: 0, dip: 0 };
}

/** Make poles (and hornets) up to a screen above the view. */
function fill(s: State) {
  const limit = s.camera + H * 2;
  while (s.top < limit) {
    const y = s.top + pathGap(s.top) * (0.8 + rand(s) * 0.2);
    const d = difficulty(y);
    // The path pole: always one you can bounce on.
    const w = 104 - d * 34 + rand(s) * 18;
    const x = w / 2 + rand(s) * (W - w);
    const moving = y > 600 && rand(s) < 0.08 + d * 0.32;
    const p = pole(s, moving ? "moving" : "bamboo", x, y, w);
    if (moving) {
      p.range = 60 + rand(s) * (W / 2 - 80);
      p.homeX = Math.min(W - w / 2 - p.range, Math.max(w / 2 + p.range, x));
      p.x = p.homeX;
      p.vx = (rand(s) < 0.5 ? -1 : 1) * (60 + d * 120 + rand(s) * 40);
    }
    // Something on it now and then.
    const r = rand(s);
    if (y > 400 && r < 0.055) p.item = "spring";
    else if (y > 2400 && r < 0.068) p.item = "copter";
    else if (r < 0.2) p.item = "bao";
    p.itemX = (rand(s) - 0.5) * (p.w - 34);
    s.poles.push(p);
    s.top = y;

    // Extra poles off the path: easy ones low down, tricky ones higher up.
    if (rand(s) < 0.32 - d * 0.1) {
      const ey = y - pathGap(y) * (0.35 + rand(s) * 0.3);
      const kind: PoleKind = y > 900 && rand(s) < 0.25 + d * 0.45 ? (rand(s) < 0.5 ? "crack" : "cloud") : "bamboo";
      const ew = 70 + rand(s) * 30;
      let ex = ew / 2 + rand(s) * (W - ew);
      // Not right on top of the path pole.
      if (Math.abs(ex - x) < (ew + w) / 2 + 10) ex = (ex + W / 2) % (W - ew) + ew / 2;
      s.poles.push(pole(s, kind, ex, ey, ew));
    }

    // Hornets higher up, away from the path pole.
    if (y > PX_PER_M * 120 && rand(s) < 0.03 + d * 0.07) {
      const hy = y - pathGap(y) * 0.5;
      const range = 50 + rand(s) * 120;
      const hx = range + 20 + rand(s) * (W - 2 * range - 40);
      if (Math.abs(hx - x) > 90) {
        s.hornets.push({ id: s.nextId++, x: hx, y: hy, homeX: hx, range, phase: rand(s) * Math.PI * 2, speed: 0.8 + rand(s) * 1.2, out: false, vy: 0 });
      }
    }
  }
}

/** Shortest signed distance from a to b round the wrapping field. */
function wrapDelta(a: number, b: number) {
  let d = b - a;
  if (d > W / 2) d -= W;
  if (d < -W / 2) d += W;
  return d;
}

export function step(s: State, input: Input): void {
  if (s.phase === "over") {
    // The panda keeps falling out of the picture after the run ends.
    const p = s.panda;
    p.vy -= GRAVITY * STEP;
    p.y += p.vy * STEP;
    s.time += STEP;
    return;
  }
  const p = s.panda;
  const steering = input.left || input.right || input.target !== null;
  if (s.phase === "ready") {
    if (!steering) return;
    s.phase = "play";
    p.vy = JUMP;
  }
  s.time += STEP;

  // Steering: towards the pointer, or with the keys.
  let want = 0;
  if (!p.stung) {
    if (input.target !== null) {
      const d = wrapDelta(p.x, input.target);
      want = Math.max(-MOVE_SPEED, Math.min(MOVE_SPEED, d * 9));
      if (Math.abs(d) < 3) want = 0;
    } else want = (input.right ? MOVE_SPEED : 0) - (input.left ? MOVE_SPEED : 0);
  }
  const dv = want - p.vx;
  const maxDv = MOVE_ACCEL * STEP;
  p.vx += Math.max(-maxDv, Math.min(maxDv, dv));
  if (Math.abs(p.vx) > 30) p.face = p.vx > 0 ? 1 : -1;
  p.x = (((p.x + p.vx * STEP) % W) + W) % W;

  // Up and down.
  const prevY = p.y;
  if (p.copter > 0) {
    p.copter -= STEP;
    p.vy = COPTER_RISE;
    if (p.copter <= 0) p.vy = JUMP * 0.6;
  } else p.vy -= GRAVITY * STEP;
  p.y += p.vy * STEP;
  p.sinceLand += STEP;

  // Moving poles, breaking and fading.
  for (const q of s.poles) {
    if (q.kind === "moving") {
      q.x += q.vx * STEP;
      if (q.x > q.homeX + q.range || q.x < q.homeX - q.range) {
        q.x = Math.max(q.homeX - q.range, Math.min(q.homeX + q.range, q.x));
        q.vx = -q.vx;
      }
    }
    if (q.broken || (q.kind === "cloud" && q.since > 0)) q.since += STEP;
    if (q.broken) q.y -= 300 * q.since * STEP * 3;
    q.dip = Math.max(0, q.dip - STEP * 5);
  }

  // Landing: only while falling, crossing the top of a pole.
  if (p.vy < 0 && p.copter <= 0 && !p.stung) {
    for (const q of s.poles) {
      if (q.broken || (q.kind === "cloud" && q.since > 0.35)) continue;
      const topY = q.y + POLE_H / 2;
      if (prevY >= topY && p.y <= topY && Math.abs(wrapDelta(q.x, p.x)) <= q.w / 2 + PANDA_HALF * 0.6) {
        p.y = topY;
        land(s, q);
        break;
      }
    }
  }

  // Items: springs and copters by touching the pole's item; bao in passing.
  for (const q of s.poles) {
    if (!q.item || q.broken) continue;
    const ix = q.x + q.itemX;
    const iy = q.y + POLE_H / 2;
    const dx = Math.abs(wrapDelta(ix, p.x));
    if (q.item === "bao") {
      if (dx < 30 && p.y < iy + 40 && p.y + PANDA_H > iy) {
        q.item = null;
        s.bonus += POINTS.bao;
        s.events.push({ type: "bao", x: ix, y: iy + 14 });
      }
    } else if (q.item === "copter" && !p.stung) {
      if (dx < 28 && p.y < iy + 36 && p.y + PANDA_H > iy) {
        q.item = null;
        p.copter = COPTER_TIME;
        s.events.push({ type: "copter", x: ix, y: iy });
      }
    }
  }

  // Hornets: hover side to side; a stomp from above knocks them out, anything else stings.
  for (const h of s.hornets) {
    if (h.out) {
      h.vy -= GRAVITY * STEP;
      h.y += h.vy * STEP;
      continue;
    }
    h.x = h.homeX + Math.sin(s.time * h.speed + h.phase) * h.range;
    const dx = Math.abs(wrapDelta(h.x, p.x));
    const dy = p.y + PANDA_H / 2 - h.y;
    if (dx < 30 && Math.abs(dy) < 34 && !p.stung) {
      if (p.copter > 0) {
        h.out = true;
        h.vy = 200;
        s.bonus += POINTS.stomp;
        s.events.push({ type: "stomp", x: h.x, y: h.y });
      } else if (p.vy < 0 && dy > 8) {
        h.out = true;
        h.vy = 100;
        p.vy = JUMP;
        p.sinceLand = 0;
        s.bonus += POINTS.stomp;
        s.events.push({ type: "stomp", x: h.x, y: h.y });
      } else {
        p.stung = true;
        p.vy = Math.min(p.vy, 200);
        s.events.push({ type: "sting", x: p.x, y: p.y + PANDA_H / 2 });
      }
    }
  }

  // Height, camera and milestones.
  if (p.y > s.best) s.best = p.y;
  const cam = p.y - CAMERA_AT;
  if (cam > s.camera) s.camera = cam;
  while (metres(s) >= s.nextMilestone) {
    s.events.push({ type: "milestone", metres: s.nextMilestone });
    s.nextMilestone += 100;
  }

  // Off the bottom: the run is over.
  if (p.y + PANDA_H < s.camera - 30) {
    s.phase = "over";
    s.events.push({ type: "fall" });
  }

  // Forget what's far below; make more above.
  s.poles = s.poles.filter((q) => q.y > s.camera - 120 && !(q.kind === "cloud" && q.since > 1.2));
  s.hornets = s.hornets.filter((h) => h.y > s.camera - 120);
  fill(s);
}

function land(s: State, q: Pole) {
  const p = s.panda;
  p.sinceLand = 0;
  q.dip = 1;
  if (q.item === "spring" && Math.abs(wrapDelta(q.x + q.itemX, p.x)) < 26) {
    p.vy = SPRING;
    s.events.push({ type: "spring", x: q.x + q.itemX, y: q.y });
    return;
  }
  p.vy = JUMP;
  s.events.push({ type: "bounce", x: p.x, y: q.y, kind: q.kind });
  if (q.kind === "crack") {
    q.broken = true;
    s.events.push({ type: "crack", x: q.x, y: q.y });
  }
  if (q.kind === "cloud" && q.since === 0) q.since = STEP;
}

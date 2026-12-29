/**
 * Panda Drive: drive a bamboo buggy as far as you can over rolling hills.
 * Gas and brake drive the wheels on the ground and tilt the buggy in the
 * air. Fuel runs down (fuel cans top it up), bamboo coins add to the score,
 * and landing on the panda's head ends the run.
 *
 * Plain TypeScript, fixed 60 Hz steps (state changed in place). The buggy
 * is four points joined by sticks (two wheel hubs and two corners of the
 * body), moved with Verlet integration, so it bounces and tips naturally.
 * Screen-style coordinates: x right, y down. The ground is a height field.
 */

export const STEP = 1 / 60;
export const WHEEL_R = 17;
export const PX_PER_M = 30;
const GRAVITY = 1100;
const ITER = 8;
const DRIVE = 1900;
const AIR_TORQUE = 6.5;
const MAX_SPEED = 620;
const FUEL_MAX = 100;
const FUEL_BURN = 2.2;
const FUEL_GAS = 3.2;

export interface P {
  x: number;
  y: number;
  px: number;
  py: number;
}
interface Stick {
  a: number;
  b: number;
  len: number;
  k: number;
}

export interface Pickup {
  id: number;
  x: number;
  y: number;
  kind: "coin" | "fuel";
  taken: boolean;
}

export type DriveEvent = { type: "coin"; x: number; y: number } | { type: "fuel" } | { type: "land"; speed: number } | { type: "crash"; why: "head" | "fuel" } | { type: "milestone"; m: number };

export interface Input {
  gas: boolean;
  brake: boolean;
}

export interface State {
  seed: number;
  pts: P[];
  sticks: Stick[];
  /** Wheel spin (radians) for drawing. */
  spin: [number, number];
  onGround: [boolean, boolean];
  fuel: number;
  coins: number;
  best: number;
  pickups: Pickup[];
  nextPickup: number;
  nextId: number;
  time: number;
  phase: "ready" | "drive" | "over";
  why: "head" | "fuel" | null;
  airTime: number;
  /** Fuel cans placed so far (one about every 250 m). */
  fuelSpawned: number;
  events: DriveEvent[];
}

function hash(n: number, seed: number) {
  const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Ground height at x: gentle at the start, hillier further on. */
export function ground(seed: number, x: number): number {
  const base = 420;
  if (x < 300) return base;
  const d = Math.min(1, (x - 300) / 9000);
  const amp = 30 + d * 150;
  const n = (k: number, f: number) => {
    const t = x / f;
    const i = Math.floor(t);
    const u = t - i;
    const s = u * u * (3 - 2 * u);
    return hash(i + k * 1000, seed) * (1 - s) + hash(i + 1 + k * 1000, seed) * s;
  };
  const ramp = Math.min(1, (x - 300) / 600);
  return base - ramp * (amp * (n(1, 420) - 0.5) * 2 + amp * 0.45 * (n(2, 170) - 0.5) * 2 + 10 * Math.sin(x / 55));
}
/** Slope angle of the ground at x. */
export const slope = (seed: number, x: number) => Math.atan2(ground(seed, x + 2) - ground(seed, x - 2), 4);

export function newGame(seed: number): State {
  const gx = 160;
  const g = ground(seed, gx);
  const hubY = g - WHEEL_R - 1;
  const pts: P[] = [
    { x: gx - 36, y: hubY, px: gx - 36, py: hubY },
    { x: gx + 36, y: hubY, px: gx + 36, py: hubY },
    { x: gx - 40, y: hubY - 26, px: gx - 40, py: hubY - 26 },
    { x: gx + 40, y: hubY - 26, px: gx + 40, py: hubY - 26 },
  ];
  const stick = (a: number, b: number, k = 1): Stick => ({ a, b, len: Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y), k });
  return {
    seed: seed >>> 0,
    pts,
    // The body is rigid; the hubs hang on slightly soft struts (suspension).
    sticks: [stick(2, 3), stick(0, 1), stick(0, 2, 0.35), stick(1, 3, 0.35), stick(0, 3, 0.5), stick(1, 2, 0.5)],
    spin: [0, 0],
    onGround: [false, false],
    fuel: FUEL_MAX,
    coins: 0,
    best: 0,
    pickups: [],
    nextPickup: 500,
    nextId: 1,
    time: 0,
    phase: "ready",
    why: null,
    airTime: 0,
    fuelSpawned: 0,
    events: [],
  };
}

/** Distance driven, in metres. */
export const metres = (s: State) => Math.max(0, Math.floor((s.pts[0].x - 124) / PX_PER_M));
export const score = (s: State) => s.best + s.coins * 5;

/** The panda's head: above the middle of the body. */
export function head(s: State) {
  const [, , a, b] = s.pts;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  return { x: mx + Math.sin(ang) * 26, y: my - Math.cos(ang) * 26, r: 11 };
}

/** The body's tilt (radians, 0 = level). */
export const tilt = (s: State) => Math.atan2(s.pts[3].y - s.pts[2].y, s.pts[3].x - s.pts[2].x);

function spawnPickups(s: State) {
  const front = s.pts[1].x;
  for (let guard = 0; guard < 40 && Number.isFinite(front) && s.nextPickup < front + 1400; guard++) {
    const x = s.nextPickup;
    const fuel = x > (s.fuelSpawned + 1) * 7500;
    if (fuel) s.fuelSpawned++;
    if (fuel) s.pickups.push({ id: s.nextId++, x, y: ground(s.seed, x) - 34, kind: "fuel", taken: false });
    else for (let i = 0; i < 5; i++) s.pickups.push({ id: s.nextId++, x: x + i * 34, y: ground(s.seed, x + i * 34) - 30, kind: "coin", taken: false });
    s.nextPickup += 260 + hash(s.nextPickup, s.seed + 9) * 300;
  }
  s.pickups = s.pickups.filter((p) => p.x > s.pts[0].x - 600);
}

export function step(s: State, input: Input) {
  if (s.phase === "over") return;
  if (s.phase === "ready" && (input.gas || input.brake)) s.phase = "drive";
  if (s.phase === "ready") return;
  s.time += STEP;
  const ins = s.phase === "drive" && s.fuel > 0 ? input : { gas: false, brake: false };
  const dt = STEP;
  // Integrate.
  for (const p of s.pts) {
    const vx = (p.x - p.px) * 0.999;
    const vy = (p.y - p.py) * 0.999;
    p.px = p.x;
    p.py = p.y;
    p.x += vx;
    p.y += vy + GRAVITY * dt * dt;
  }
  // In the air, gas and brake tilt the buggy.
  const airborne = !s.onGround[0] && !s.onGround[1];
  if (airborne && (ins.gas || ins.brake)) {
    const dir = ins.gas ? -1 : 1;
    const [a, b] = [s.pts[2], s.pts[3]];
    const ang = tilt(s);
    const nx = -Math.sin(ang) * AIR_TORQUE * dt * dir;
    const ny = Math.cos(ang) * AIR_TORQUE * dt * dir;
    a.x -= nx;
    a.y -= ny;
    b.x += nx;
    b.y += ny;
  }
  for (let it = 0; it < ITER; it++) {
    for (const st of s.sticks) {
      const a = s.pts[st.a];
      const b = s.pts[st.b];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const diff = ((d - st.len) / d) * 0.5 * st.k;
      a.x += dx * diff;
      a.y += dy * diff;
      b.x -= dx * diff;
      b.y -= dy * diff;
    }
    // Wheels on the ground.
    for (const w of [0, 1] as const) {
      const p = s.pts[w];
      const g = ground(s.seed, p.x);
      const ang = slope(s.seed, p.x);
      const nx = Math.sin(ang);
      const ny = -Math.cos(ang);
      // Distance from the hub to the ground line along its normal.
      const depth = (g - p.y) * -ny - WHEEL_R;
      if (depth < 0) {
        p.x -= nx * depth;
        p.y -= ny * depth;
        if (it === ITER - 1) {
          if (!s.onGround[w]) {
            const vy = p.y - p.py;
            if (vy > 6) s.events.push({ type: "land", speed: vy });
          }
          s.onGround[w] = true;
        }
      } else if (it === ITER - 1) s.onGround[w] = depth < 2;
    }
  }
  // Drive and friction on wheels touching the ground.
  for (const w of [0, 1] as const) {
    const p = s.pts[w];
    if (!s.onGround[w]) continue;
    const ang = slope(s.seed, p.x);
    const tx = Math.cos(ang);
    const ty = Math.sin(ang);
    let vx = p.x - p.px;
    let vy = p.y - p.py;
    let along = vx * tx + vy * ty;
    const perp = -vx * ty + vy * tx;
    const maxStep = MAX_SPEED * dt;
    if (ins.gas && along < maxStep) along += DRIVE * dt * dt;
    else if (ins.brake) along -= DRIVE * dt * dt * (along > 0 ? 1.4 : 0.7);
    else along *= 0.996;
    along = Math.max(-maxStep * 0.6, Math.min(maxStep, along));
    vx = tx * along - ty * perp * 0.9;
    vy = ty * along + tx * perp * 0.9;
    p.px = p.x - vx;
    p.py = p.y - vy;
  }
  s.spin[0] += (s.pts[0].x - s.pts[0].px) / WHEEL_R;
  s.spin[1] += (s.pts[1].x - s.pts[1].px) / WHEEL_R;
  // Fuel.
  s.fuel = Math.max(0, s.fuel - (FUEL_BURN + (ins.gas ? FUEL_GAS : 0)) * dt);
  // Pickups.
  spawnPickups(s);
  const hd = head(s);
  for (const pk of s.pickups) {
    if (pk.taken) continue;
    const near = [s.pts[0], s.pts[1], s.pts[2], s.pts[3], hd].some((p) => Math.hypot(p.x - pk.x, p.y - pk.y) < 30);
    if (!near) continue;
    pk.taken = true;
    if (pk.kind === "coin") {
      s.coins++;
      s.events.push({ type: "coin", x: pk.x, y: pk.y });
    } else {
      s.fuel = FUEL_MAX;
      s.events.push({ type: "fuel" });
    }
  }
  // Distance and milestones.
  const m = metres(s);
  if (m > s.best) {
    if (Math.floor(m / 100) > Math.floor(s.best / 100)) s.events.push({ type: "milestone", m: Math.floor(m / 100) * 100 });
    s.best = m;
  }
  s.airTime = airborne ? s.airTime + dt : 0;
  // The end: head on the ground, or out of fuel and stopped.
  if (hd.y + hd.r * 0.6 > ground(s.seed, hd.x)) {
    s.phase = "over";
    s.why = "head";
    s.events.push({ type: "crash", why: "head" });
    return;
  }
  const speed = Math.hypot(s.pts[0].x - s.pts[0].px, s.pts[0].y - s.pts[0].py);
  if (s.fuel <= 0 && speed < 0.05 && !airborne) {
    s.phase = "over";
    s.why = "fuel";
    s.events.push({ type: "crash", why: "fuel" });
  }
}

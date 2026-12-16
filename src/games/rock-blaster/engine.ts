/**
 * Rock Blaster: a space shooter in the drifting-rocks genre (our own rules,
 * look and code). Plain TypeScript: no React, no browser APIs.
 *
 * The world is stepped at a fixed rate (STEP). `step` updates the world it is
 * given in place, because it runs 60 times a second; nothing else is touched.
 * Randomness comes from a seeded generator kept in the world, so the same seed
 * and inputs always give the same game (handy for tests).
 *
 * Online, every browser flies its own ship (`local: true` ships get inputs and
 * collision checks here) and sees the other ships as `local: false` ghosts that
 * just drift between network updates. Only the world with `authority` (solo, or
 * the room host) moves rocks and saucers, decides hits and keeps the scores.
 */

export const W = 1000;
export const H = 700;
export const STEP = 1 / 60;

export const SHIP_R = 12;
const TURN = 4.4; // rad/s
const THRUST = 360; // px/s²
const DRAG = 0.45; // share of speed lost per second
const MAX_SPEED = 430;
const BULLET_SPEED = 580;
const BULLET_LIFE = 0.95;
const FIRE_GAP = 0.17;
const MAX_BULLETS = 5;
export const SHIELD_TIME = 2.6;
const RESPAWN_TIME = 1.6;
const WARP_OUT = 0.35;
const HYPER_GAP = 1.6;

export const ROCK_R: Record<RockSize, number> = { 1: 14, 2: 27, 3: 46 };
const ROCK_POINTS: Record<RockSize, number> = { 1: 100, 2: 50, 3: 20 };
export const SAUCER_POINTS = { big: 200, small: 1000 } as const;
export const RIVAL_POINTS = 300;
export const START_LIVES = 3;
export const EXTRA_LIFE_EVERY = 10_000;
const SAUCER_R = { big: 20, small: 12 } as const;
const SAUCER_BULLET_SPEED = 300;

export type RockSize = 1 | 2 | 3;

export interface Input {
  left: boolean;
  right: boolean;
  thrust: boolean;
  fire: boolean;
  hyper: boolean;
}
export const NO_INPUT: Input = {
  left: false,
  right: false,
  thrust: false,
  fire: false,
  hyper: false,
};

export interface Ship {
  /** Seat key online ("p0"…), "me" in solo. */
  id: string;
  name: string;
  /** 0–3: which neon colour. */
  color: number;
  /** Flown on this device (inputs and own collision checks happen here). */
  local: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  thrusting: boolean;
  alive: boolean;
  /** Seconds until it comes back after a crash (when alive is false). */
  respawnIn: number;
  /** Seconds of protection left. */
  shield: number;
  /** Seconds left inside hyperspace (invisible, can't be hit). */
  warp: number;
  cooldown: number;
  hyperCooldown: number;
  lives: number;
  score: number;
  /** Previous fire/hyper button, for presses. */
  hyperHeld: boolean;
}

export interface Bullet {
  id: number;
  /** A ship id, or "saucer". */
  owner: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export interface Rock {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: RockSize;
  a: number;
  spin: number;
  /** 0–3: which neon colour. */
  hue: number;
}

export interface Saucer {
  id: number;
  small: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fireIn: number;
  turnIn: number;
}

export type WorldEvent =
  | {
      type: "rock";
      x: number;
      y: number;
      size: RockSize;
      hue: number;
      by: string | null;
      points: number;
    }
  | {
      type: "ship";
      id: string;
      x: number;
      y: number;
      color: number;
      by: string | null;
    }
  | {
      type: "saucer";
      x: number;
      y: number;
      small: boolean;
      by: string | null;
      points: number;
    }
  | { type: "fire"; owner: string; x: number; y: number }
  | {
      type: "warp";
      id: string;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
    }
  | { type: "wave"; wave: number }
  | { type: "life"; id: string }
  | { type: "saucerIn"; small: boolean }
  | { type: "gameOver" };

export interface World {
  mode: "solo" | "online";
  /** Moves rocks and saucers, decides hits and scores. */
  authority: boolean;
  time: number;
  wave: number;
  /** Seconds until the next wave starts (when the field is clear). */
  waveIn: number;
  rocks: Rock[];
  bullets: Bullet[];
  saucer: Saucer | null;
  saucerIn: number;
  ships: Ship[];
  rng: number;
  nextId: number;
  over: boolean;
  /** Filled by `step`, read and cleared by the caller each frame. */
  events: WorldEvent[];
  /** What crashed local ships this frame, for the network layer (cleared by the caller). */
  crashes: { victim: string; crash: Crash }[];
}

export interface ShipSeat {
  id: string;
  name: string;
  color: number;
  local: boolean;
}

/* ---------------- helpers ---------------- */

/** mulberry32: small, fast, seedable. */
export function random(world: World): number {
  let t = (world.rng = (world.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (world: World, lo: number, hi: number) =>
  lo + (hi - lo) * random(world);

export function wrap(v: number, size: number) {
  return v < 0 ? v + size : v >= size ? v - size : v;
}

/** Shortest offset from a to b on the wrapping field. */
export function delta(a: number, b: number, size: number) {
  let d = b - a;
  if (d > size / 2) d -= size;
  else if (d < -size / 2) d += size;
  return d;
}

export function dist2(ax: number, ay: number, bx: number, by: number) {
  const dx = delta(ax, bx, W);
  const dy = delta(ay, by, H);
  return dx * dx + dy * dy;
}

const hits = (
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
) => dist2(ax, ay, bx, by) < (ar + br) * (ar + br);

export const canBeHit = (s: Ship) => s.alive && s.warp <= 0 && s.shield <= 0;

/* ---------------- set-up ---------------- */

export function createWorld(opts: {
  seed: number;
  seats: ShipSeat[];
  mode: "solo" | "online";
  authority: boolean;
}): World {
  const world: World = {
    mode: opts.mode,
    authority: opts.authority,
    time: 0,
    wave: 0,
    waveIn: 0,
    rocks: [],
    bullets: [],
    saucer: null,
    saucerIn: 0,
    ships: [],
    rng: opts.seed | 0,
    nextId: 1,
    over: false,
    events: [],
    crashes: [],
  };
  const n = opts.seats.length;
  opts.seats.forEach((seat, i) => {
    const spot = startSpot(i, n);
    world.ships.push({
      id: seat.id,
      name: seat.name,
      color: seat.color,
      local: seat.local,
      x: spot.x,
      y: spot.y,
      vx: 0,
      vy: 0,
      a: spot.a,
      thrusting: false,
      alive: true,
      respawnIn: 0,
      shield: SHIELD_TIME,
      warp: 0,
      cooldown: 0,
      hyperCooldown: 0,
      lives: opts.mode === "solo" ? START_LIVES : Infinity,
      score: 0,
      hyperHeld: false,
    });
  });
  if (world.authority) startWave(world);
  return world;
}

/** Ships start spread around the middle, facing outward. */
export function startSpot(i: number, n: number) {
  if (n <= 1) return { x: W / 2, y: H / 2, a: -Math.PI / 2 };
  const spots = [
    { x: W * 0.38, y: H * 0.5, a: Math.PI },
    { x: W * 0.62, y: H * 0.5, a: 0 },
    { x: W * 0.5, y: H * 0.36, a: -Math.PI / 2 },
    { x: W * 0.5, y: H * 0.64, a: Math.PI / 2 },
  ];
  return spots[i % 4];
}

function startWave(world: World) {
  world.wave += 1;
  const count = Math.min(4 + world.wave, 11);
  const speed = Math.min(42 + world.wave * 6, 90);
  for (let k = 0; k < count; k++) {
    // Along the edges, away from the ships.
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 20; tries++) {
      const edge = random(world);
      x = edge < 0.5 ? random(world) * W : random(world) < 0.5 ? 0 : W - 1;
      y = edge < 0.5 ? (random(world) < 0.5 ? 0 : H - 1) : random(world) * H;
      if (world.ships.every((s) => dist2(s.x, s.y, x, y) > 200 * 200)) break;
    }
    const dir = random(world) * Math.PI * 2;
    const v = speed * between(world, 0.6, 1.2);
    world.rocks.push(
      newRock(world, x, y, Math.cos(dir) * v, Math.sin(dir) * v, 3),
    );
  }
  world.saucerIn = between(world, 14, 22);
  world.events.push({ type: "wave", wave: world.wave });
}

function newRock(
  world: World,
  x: number,
  y: number,
  vx: number,
  vy: number,
  size: RockSize,
): Rock {
  return {
    id: world.nextId++,
    x,
    y,
    vx,
    vy,
    size,
    a: random(world) * Math.PI * 2,
    spin: between(world, -1.2, 1.2),
    hue: Math.floor(random(world) * 4),
  };
}

/* ---------------- the step ---------------- */

/**
 * Advance one STEP. `inputs` holds the controls of local ships by id.
 */
export function step(world: World, inputs: Record<string, Input>) {
  const dt = STEP;
  world.time += dt;

  for (const ship of world.ships) {
    if (ship.local) stepShip(world, ship, inputs[ship.id] ?? NO_INPUT, dt);
    else driftShip(ship, dt);
  }

  for (const b of world.bullets) {
    b.x = wrap(b.x + b.vx * dt, W);
    b.y = wrap(b.y + b.vy * dt, H);
    b.life -= dt;
  }
  world.bullets = world.bullets.filter((b) => b.life > 0);

  if (world.authority) {
    for (const r of world.rocks) {
      r.x = wrap(r.x + r.vx * dt, W);
      r.y = wrap(r.y + r.vy * dt, H);
      r.a += r.spin * dt;
    }
    stepSaucer(world, dt);
    bulletsVsRocks(world);
    bulletsVsSaucer(world);
  } else {
    // A copy of the host's rocks: keep them drifting between updates.
    for (const r of world.rocks) {
      r.x = wrap(r.x + r.vx * dt, W);
      r.y = wrap(r.y + r.vy * dt, H);
      r.a += r.spin * dt;
    }
    if (world.saucer) {
      world.saucer.x += world.saucer.vx * dt;
      world.saucer.y = wrap(world.saucer.y + world.saucer.vy * dt, H);
    }
    // Bullets stop at rocks straight away; the host decides the hit.
    world.bullets = world.bullets.filter(
      (b) =>
        b.owner === "saucer" ||
        !world.rocks.some((r) =>
          hits(b.x, b.y, 2, r.x, r.y, ROCK_R[r.size] * 0.9),
        ),
    );
  }

  for (const ship of world.ships) if (ship.local) localCollisions(world, ship);

  if (world.authority) {
    if (world.rocks.length === 0 && !world.saucer) {
      if (world.waveIn <= 0) world.waveIn = 2;
      world.waveIn -= dt;
      if (world.waveIn <= 0) startWave(world);
    }
    if (
      world.mode === "solo" &&
      !world.over &&
      world.ships.every((s) => !s.alive && s.lives <= 0)
    ) {
      world.over = true;
      world.events.push({ type: "gameOver" });
    }
  }
}

function stepShip(world: World, ship: Ship, input: Input, dt: number) {
  ship.cooldown = Math.max(0, ship.cooldown - dt);
  ship.hyperCooldown = Math.max(0, ship.hyperCooldown - dt);
  ship.shield = Math.max(0, ship.shield - dt);

  if (!ship.alive) {
    ship.thrusting = false;
    if (ship.lives <= 0) return;
    ship.respawnIn -= dt;
    if (ship.respawnIn <= 0) respawn(world, ship);
    return;
  }

  if (ship.warp > 0) {
    ship.warp -= dt;
    ship.thrusting = false;
    if (ship.warp <= 0) {
      ship.warp = 0;
      ship.shield = Math.max(ship.shield, 0.5);
    }
    ship.hyperHeld = input.hyper;
    return;
  }

  if (input.left) ship.a -= TURN * dt;
  if (input.right) ship.a += TURN * dt;
  ship.thrusting = input.thrust;
  if (input.thrust) {
    ship.vx += Math.cos(ship.a) * THRUST * dt;
    ship.vy += Math.sin(ship.a) * THRUST * dt;
  }
  const keep = 1 - DRAG * dt;
  ship.vx *= keep;
  ship.vy *= keep;
  const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
  if (speed > MAX_SPEED) {
    ship.vx *= MAX_SPEED / speed;
    ship.vy *= MAX_SPEED / speed;
  }
  ship.x = wrap(ship.x + ship.vx * dt, W);
  ship.y = wrap(ship.y + ship.vy * dt, H);

  if (
    input.fire &&
    ship.cooldown <= 0 &&
    world.bullets.filter((b) => b.owner === ship.id).length < MAX_BULLETS
  ) {
    fire(world, ship);
  }
  if (input.hyper && !ship.hyperHeld && ship.hyperCooldown <= 0)
    hyperspace(world, ship);
  ship.hyperHeld = input.hyper;
}

/** Other players' ships between network updates. */
function driftShip(ship: Ship, dt: number) {
  if (!ship.alive || ship.warp > 0) return;
  ship.x = wrap(ship.x + ship.vx * dt, W);
  ship.y = wrap(ship.y + ship.vy * dt, H);
  ship.shield = Math.max(0, ship.shield - dt);
}

export function fire(world: World, ship: Ship) {
  ship.cooldown = FIRE_GAP;
  const cos = Math.cos(ship.a);
  const sin = Math.sin(ship.a);
  const b: Bullet = {
    id: world.nextId++,
    owner: ship.id,
    x: wrap(ship.x + cos * (SHIP_R + 2), W),
    y: wrap(ship.y + sin * (SHIP_R + 2), H),
    vx: ship.vx + cos * BULLET_SPEED,
    vy: ship.vy + sin * BULLET_SPEED,
    life: BULLET_LIFE,
  };
  world.bullets.push(b);
  world.events.push({ type: "fire", owner: ship.id, x: b.x, y: b.y });
  return b;
}

function hyperspace(world: World, ship: Ship) {
  const fromX = ship.x;
  const fromY = ship.y;
  // Somewhere not right on top of a rock.
  let x = 0;
  let y = 0;
  for (let tries = 0; tries < 12; tries++) {
    x = between(world, 40, W - 40);
    y = between(world, 40, H - 40);
    if (
      world.rocks.every(
        (r) => dist2(r.x, r.y, x, y) > (ROCK_R[r.size] + 50) ** 2,
      )
    )
      break;
  }
  ship.x = x;
  ship.y = y;
  ship.vx = 0;
  ship.vy = 0;
  ship.warp = WARP_OUT;
  ship.hyperCooldown = HYPER_GAP;
  world.events.push({
    type: "warp",
    id: ship.id,
    fromX,
    fromY,
    toX: x,
    toY: y,
  });
}

function respawn(world: World, ship: Ship) {
  let spot = { x: W / 2, y: H / 2 };
  if (world.mode === "online") {
    let best = spot;
    let bestRoom = -1;
    for (let tries = 0; tries < 10; tries++) {
      const p = {
        x: between(world, 80, W - 80),
        y: between(world, 80, H - 80),
      };
      const room = Math.min(
        ...world.rocks.map((r) => dist2(r.x, r.y, p.x, p.y)),
        1e9,
      );
      if (room > bestRoom) {
        bestRoom = room;
        best = p;
      }
    }
    spot = best;
  }
  ship.alive = true;
  ship.x = spot.x;
  ship.y = spot.y;
  ship.vx = 0;
  ship.vy = 0;
  ship.a = -Math.PI / 2;
  ship.shield = SHIELD_TIME;
  ship.warp = 0;
}

/** A local ship crashes (into a rock, a saucer, a bullet). */
export function crash(world: World, ship: Ship, by: string | null) {
  ship.alive = false;
  ship.thrusting = false;
  ship.respawnIn = RESPAWN_TIME;
  if (world.mode === "solo") ship.lives -= 1;
  world.events.push({
    type: "ship",
    id: ship.id,
    x: ship.x,
    y: ship.y,
    color: ship.color,
    by,
  });
}

function stepSaucer(world: World, dt: number) {
  if (!world.saucer) {
    if (world.rocks.length === 0) return;
    world.saucerIn -= dt;
    if (world.saucerIn > 0) return;
    const best = Math.max(0, ...world.ships.map((s) => s.score));
    const smallChance = Math.min(0.15 + world.wave * 0.08 + best / 40_000, 0.8);
    const small = random(world) < smallChance;
    const fromLeft = random(world) < 0.5;
    world.saucer = {
      id: world.nextId++,
      small,
      x: fromLeft ? -30 : W + 30,
      y: between(world, 60, H - 60),
      vx: (fromLeft ? 1 : -1) * (small ? 150 : 100),
      vy: 0,
      fireIn: 1,
      turnIn: between(world, 0.8, 1.6),
    };
    world.events.push({ type: "saucerIn", small });
    return;
  }
  const s = world.saucer;
  s.x += s.vx * dt;
  s.y = wrap(s.y + s.vy * dt, H);
  s.turnIn -= dt;
  if (s.turnIn <= 0) {
    s.turnIn = between(world, 0.8, 1.6);
    s.vy = [-70, 0, 70][Math.floor(random(world) * 3)];
  }
  s.fireIn -= dt;
  if (s.fireIn <= 0) {
    s.fireIn = s.small ? 0.9 : 1.2;
    const targets = world.ships.filter((t) => t.alive && t.warp <= 0);
    let dir = random(world) * Math.PI * 2;
    if (s.small && targets.length) {
      const t = targets.reduce((a, b) =>
        dist2(s.x, s.y, a.x, a.y) < dist2(s.x, s.y, b.x, b.y) ? a : b,
      );
      const miss = Math.max(0.05, 0.45 - world.wave * 0.05);
      dir =
        Math.atan2(delta(s.y, t.y, H), delta(s.x, t.x, W)) +
        between(world, -miss, miss);
    }
    world.bullets.push({
      id: world.nextId++,
      owner: "saucer",
      x: s.x,
      y: s.y,
      vx: Math.cos(dir) * SAUCER_BULLET_SPEED,
      vy: Math.sin(dir) * SAUCER_BULLET_SPEED,
      life: 1.3,
    });
    world.events.push({ type: "fire", owner: "saucer", x: s.x, y: s.y });
  }
  if (s.x < -40 || s.x > W + 40) {
    world.saucer = null;
    world.saucerIn = between(world, 12, 20);
  }
}

/** Break a rock: score it for `by` and split it in two. */
export function breakRock(
  world: World,
  rock: Rock,
  by: string | null,
  push?: { vx: number; vy: number },
) {
  world.rocks = world.rocks.filter((r) => r !== rock);
  const points = by ? ROCK_POINTS[rock.size] : 0;
  if (by) award(world, by, points);
  world.events.push({
    type: "rock",
    x: rock.x,
    y: rock.y,
    size: rock.size,
    hue: rock.hue,
    by,
    points,
  });
  if (rock.size === 1) return;
  const size = (rock.size - 1) as RockSize;
  const base = Math.atan2(rock.vy, rock.vx);
  const speed = Math.sqrt(rock.vx * rock.vx + rock.vy * rock.vy);
  for (const side of [-1, 1]) {
    const dir = base + side * between(world, 0.35, 0.9);
    const v = Math.min(speed * between(world, 1.2, 1.6) + 12, 150);
    const child = newRock(
      world,
      rock.x,
      rock.y,
      Math.cos(dir) * v,
      Math.sin(dir) * v,
      size,
    );
    if (push) {
      child.vx += push.vx * 0.04;
      child.vy += push.vy * 0.04;
    }
    child.hue = rock.hue;
    world.rocks.push(child);
  }
}

/** Points for a ship, with an extra life every EXTRA_LIFE_EVERY in solo. */
export function award(world: World, id: string, points: number) {
  const ship = world.ships.find((s) => s.id === id);
  if (!ship || points <= 0) return;
  const before = Math.floor(ship.score / EXTRA_LIFE_EVERY);
  ship.score += points;
  if (
    world.mode === "solo" &&
    Math.floor(ship.score / EXTRA_LIFE_EVERY) > before
  ) {
    ship.lives += 1;
    world.events.push({ type: "life", id });
  }
}

function bulletsVsRocks(world: World) {
  for (const b of [...world.bullets]) {
    const rock = world.rocks.find((r) =>
      hits(b.x, b.y, 2, r.x, r.y, ROCK_R[r.size] * 0.9),
    );
    if (!rock) continue;
    world.bullets = world.bullets.filter((x) => x !== b);
    breakRock(world, rock, b.owner === "saucer" ? null : b.owner, {
      vx: b.vx,
      vy: b.vy,
    });
  }
}

function bulletsVsSaucer(world: World) {
  const s = world.saucer;
  if (!s) return;
  const r = s.small ? SAUCER_R.small : SAUCER_R.big;
  const b = world.bullets.find(
    (x) => x.owner !== "saucer" && hits(x.x, x.y, 2, s.x, s.y, r),
  );
  if (!b) return;
  world.bullets = world.bullets.filter((x) => x !== b);
  downSaucer(world, b.owner);
}

export function downSaucer(world: World, by: string | null) {
  const s = world.saucer;
  if (!s) return;
  const points = by ? (s.small ? SAUCER_POINTS.small : SAUCER_POINTS.big) : 0;
  if (by) award(world, by, points);
  world.events.push({
    type: "saucer",
    x: s.x,
    y: s.y,
    small: s.small,
    by,
    points,
  });
  world.saucer = null;
  world.saucerIn = between(world, 12, 20);
}

/**
 * Collisions a local ship checks for itself: rocks, the saucer, saucer
 * bullets and (online) rival bullets. Returns what hit it, if anything.
 */
function localCollisions(world: World, ship: Ship) {
  if (!canBeHit(ship)) return;
  const rock = world.rocks.find((r) =>
    hits(ship.x, ship.y, SHIP_R * 0.8, r.x, r.y, ROCK_R[r.size] * 0.85),
  );
  if (rock) {
    crash(world, ship, null);
    if (world.authority) breakRock(world, rock, ship.id);
    world.crashes.push({
      victim: ship.id,
      crash: { kind: "rock", id: rock.id },
    });
    return;
  }
  const s = world.saucer;
  if (
    s &&
    hits(
      ship.x,
      ship.y,
      SHIP_R * 0.8,
      s.x,
      s.y,
      s.small ? SAUCER_R.small : SAUCER_R.big,
    )
  ) {
    crash(world, ship, "saucer");
    if (world.authority) downSaucer(world, ship.id);
    world.crashes.push({ victim: ship.id, crash: { kind: "saucer" } });
    return;
  }
  const bullet = world.bullets.find(
    (b) =>
      b.owner !== ship.id && hits(ship.x, ship.y, SHIP_R * 0.8, b.x, b.y, 2),
  );
  if (bullet) {
    world.bullets = world.bullets.filter((b) => b !== bullet);
    crash(world, ship, bullet.owner);
    if (bullet.owner !== "saucer" && world.authority)
      award(world, bullet.owner, RIVAL_POINTS);
    world.crashes.push({
      victim: ship.id,
      crash:
        bullet.owner === "saucer"
          ? { kind: "saucer-shot" }
          : { kind: "rival", by: bullet.owner },
    });
  }
}

/** What crashed a local ship, for the host: the rock to break, or the rival to score. */
export type Crash =
  | { kind: "rock"; id: number }
  | { kind: "saucer" }
  | { kind: "saucer-shot" }
  | { kind: "rival"; by: string };

export function parseCrash(raw: unknown): Crash | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  if (c.kind === "rock" && num(c.id, 0, 1e9))
    return { kind: "rock", id: c.id as number };
  if (c.kind === "saucer" || c.kind === "saucer-shot") return { kind: c.kind };
  if (c.kind === "rival" && typeof c.by === "string" && /^p[0-3]$/.test(c.by))
    return { kind: "rival", by: c.by };
  return null;
}

/** The host applies another player's crash: break the rock, score the rival. */
export function applyRemoteCrash(
  world: World,
  victim: string,
  crashInfo: Crash,
) {
  if (!world.authority) return;
  if (crashInfo.kind === "rock") {
    const rock = world.rocks.find((r) => r.id === crashInfo.id);
    if (rock) breakRock(world, rock, victim);
  } else if (crashInfo.kind === "saucer") {
    downSaucer(world, victim);
  } else if (crashInfo.kind === "rival") {
    award(world, crashInfo.by, RIVAL_POINTS);
  }
}

/* ---------------- online snapshots ---------------- */

/** Rocks, saucer and saucer bullets as small number arrays (sent ~10 times a second by the host). */
export interface Snapshot {
  rocks: number[][];
  saucer: number[] | null;
  shots: number[][];
  scores: Record<string, number>;
  wave: number;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

export function snapshot(world: World): Snapshot {
  return {
    rocks: world.rocks.map((r) => [
      r.id,
      round1(r.x),
      round1(r.y),
      round1(r.vx),
      round1(r.vy),
      r.size,
      Math.round(r.a * 100) / 100,
      Math.round(r.spin * 100) / 100,
      r.hue,
    ]),
    saucer: world.saucer
      ? [
          world.saucer.id,
          world.saucer.small ? 1 : 0,
          round1(world.saucer.x),
          round1(world.saucer.y),
          round1(world.saucer.vx),
          round1(world.saucer.vy),
        ]
      : null,
    shots: world.bullets
      .filter((b) => b.owner === "saucer")
      .map((b) => [
        b.id,
        round1(b.x),
        round1(b.y),
        round1(b.vx),
        round1(b.vy),
        Math.round(b.life * 100) / 100,
      ]),
    scores: Object.fromEntries(world.ships.map((s) => [s.id, s.score])),
    wave: world.wave,
  };
}

const num = (v: unknown, lo: number, hi: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

/** Check a snapshot that came over the network. */
export function parseSnapshot(raw: unknown): Snapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (
    !Array.isArray(r.rocks) ||
    r.rocks.length > 80 ||
    !Array.isArray(r.shots) ||
    r.shots.length > 40
  )
    return null;
  if (!num(r.wave, 0, 10_000)) return null;
  const rocks: number[][] = [];
  for (const x of r.rocks) {
    if (
      !Array.isArray(x) ||
      x.length !== 9 ||
      !x.every((v) => num(v, -1e7, 1e9))
    )
      return null;
    if (![1, 2, 3].includes(x[5] as number)) return null;
    rocks.push(x as number[]);
  }
  const shots: number[][] = [];
  for (const x of r.shots) {
    if (
      !Array.isArray(x) ||
      x.length !== 6 ||
      !x.every((v) => num(v, -1e7, 1e9))
    )
      return null;
    shots.push(x as number[]);
  }
  let saucer: number[] | null = null;
  if (r.saucer !== null) {
    if (
      !Array.isArray(r.saucer) ||
      r.saucer.length !== 6 ||
      !r.saucer.every((v) => num(v, -1e7, 1e9))
    )
      return null;
    saucer = r.saucer as number[];
  }
  if (!r.scores || typeof r.scores !== "object") return null;
  const scores: Record<string, number> = {};
  for (const [k, v] of Object.entries(r.scores as Record<string, unknown>)) {
    if (!/^p[0-3]$/.test(k) || !num(v, 0, 1e9)) return null;
    scores[k] = v as number;
  }
  return { rocks, saucer, shots, scores, wave: r.wave as number };
}

/**
 * A guest takes the host's snapshot. Rocks that vanished turn into explosion
 * events (so everyone sees the hit), and scores follow the host.
 */
export function applySnapshot(world: World, snap: Snapshot) {
  const next = new Map(snap.rocks.map((r) => [r[0], r]));
  for (const old of world.rocks) {
    if (!next.has(old.id))
      world.events.push({
        type: "rock",
        x: old.x,
        y: old.y,
        size: old.size,
        hue: old.hue,
        by: null,
        points: 0,
      });
  }
  world.rocks = snap.rocks.map(([id, x, y, vx, vy, size, a, spin, hue]) => ({
    id,
    x,
    y,
    vx,
    vy,
    size: size as RockSize,
    a,
    spin,
    hue: hue & 3,
  }));
  if (world.saucer && (!snap.saucer || snap.saucer[0] !== world.saucer.id)) {
    const s = world.saucer;
    if (s.x > 0 && s.x < W)
      world.events.push({
        type: "saucer",
        x: s.x,
        y: s.y,
        small: s.small,
        by: null,
        points: 0,
      });
  }
  if (snap.saucer && !world.saucer)
    world.events.push({ type: "saucerIn", small: snap.saucer[1] === 1 });
  world.saucer = snap.saucer
    ? {
        id: snap.saucer[0],
        small: snap.saucer[1] === 1,
        x: snap.saucer[2],
        y: snap.saucer[3],
        vx: snap.saucer[4],
        vy: snap.saucer[5],
        fireIn: 9,
        turnIn: 9,
      }
    : null;
  const known = new Set(
    world.bullets.filter((b) => b.owner === "saucer").map((b) => b.id),
  );
  world.bullets = world.bullets.filter((b) => b.owner !== "saucer");
  for (const [id, x, y, vx, vy, life] of snap.shots) {
    if (!known.has(id))
      world.events.push({ type: "fire", owner: "saucer", x, y });
    world.bullets.push({ id, owner: "saucer", x, y, vx, vy, life });
  }
  for (const ship of world.ships)
    if (snap.scores[ship.id] !== undefined) ship.score = snap.scores[ship.id];
  if (snap.wave > world.wave) {
    if (world.wave > 0) world.events.push({ type: "wave", wave: snap.wave });
    world.wave = snap.wave;
  }
}

/** One ship's pose, sent ~12 times a second by its pilot. */
export type Pose = [
  x: number,
  y: number,
  vx: number,
  vy: number,
  a: number,
  flags: number,
];
const F_ALIVE = 1;
const F_THRUST = 2;
const F_SHIELD = 4;
const F_WARP = 8;

export function poseOf(ship: Ship): Pose {
  const flags =
    (ship.alive ? F_ALIVE : 0) |
    (ship.thrusting ? F_THRUST : 0) |
    (ship.shield > 0 ? F_SHIELD : 0) |
    (ship.warp > 0 ? F_WARP : 0);
  return [
    round1(ship.x),
    round1(ship.y),
    round1(ship.vx),
    round1(ship.vy),
    Math.round(ship.a * 100) / 100,
    flags,
  ];
}

export function parsePose(raw: unknown): Pose | null {
  if (!Array.isArray(raw) || raw.length !== 6) return null;
  const [x, y, vx, vy, a, f] = raw;
  if (
    !num(x, -10, W + 10) ||
    !num(y, -10, H + 10) ||
    !num(vx, -1000, 1000) ||
    !num(vy, -1000, 1000) ||
    !num(a, -1e6, 1e6) ||
    !num(f, 0, 15)
  )
    return null;
  return raw as Pose;
}

/** Bullets a pilot fired since its last pose: [id, x, y, vx, vy, life]. */
export function parseShots(raw: unknown): number[][] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > MAX_BULLETS * 2) return null;
  for (const b of raw) {
    if (
      !Array.isArray(b) ||
      b.length !== 6 ||
      !b.every((v) => num(v, -1e7, 1e9))
    )
      return null;
    if (b[5] > BULLET_LIFE) return null;
  }
  return raw as number[][];
}

/** A remote pilot's pose and fresh bullets land in this world. */
export function applyPose(
  world: World,
  id: string,
  pose: Pose,
  shots: number[][],
) {
  const ship = world.ships.find((s) => s.id === id);
  if (!ship || ship.local) return;
  const [x, y, vx, vy, a, flags] = pose;
  const alive = (flags & F_ALIVE) !== 0;
  if (ship.alive && !alive)
    world.events.push({
      type: "ship",
      id,
      x: ship.x,
      y: ship.y,
      color: ship.color,
      by: null,
    });
  const warp = (flags & F_WARP) !== 0;
  if (warp && ship.warp <= 0 && alive)
    world.events.push({
      type: "warp",
      id,
      fromX: ship.x,
      fromY: ship.y,
      toX: x,
      toY: y,
    });
  // Small corrections glide in; big jumps (wrap, warp, respawn) snap.
  const far =
    dist2(ship.x, ship.y, x, y) > 60 * 60 ||
    Math.abs(delta(ship.x, x, W)) !== Math.abs(x - ship.x);
  ship.x = far ? x : ship.x + (x - ship.x) * 0.5;
  ship.y = far ? y : ship.y + (y - ship.y) * 0.5;
  ship.vx = vx;
  ship.vy = vy;
  ship.a = a;
  ship.alive = alive;
  ship.thrusting = (flags & F_THRUST) !== 0;
  ship.shield = (flags & F_SHIELD) !== 0 ? Math.max(ship.shield, 0.3) : 0;
  ship.warp = warp ? 0.3 : 0;
  const mine = new Set(
    world.bullets.filter((b) => b.owner === id).map((b) => b.id),
  );
  for (const [bid, bx, by, bvx, bvy, life] of shots) {
    if (mine.has(bid)) continue;
    world.bullets.push({
      id: bid,
      owner: id,
      x: bx,
      y: by,
      vx: bvx,
      vy: bvy,
      life,
    });
    world.events.push({ type: "fire", owner: id, x: bx, y: by });
  }
}

/** Remote ships whose pilot has gone quiet (closed the tab, lost the connection) leave the field. */
export function hideQuietShips(world: World, quiet: (id: string) => boolean) {
  for (const ship of world.ships) if (!ship.local && ship.alive && quiet(ship.id)) ship.alive = false;
}

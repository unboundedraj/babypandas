/**
 * Panda Float: a panda drifts up holding a balloon (our own game and art).
 * Steer left and right through gaps in bamboo walls and past pinwheels, and
 * swat birds and acorns away with the free paw before they pop the balloon.
 * Plain TypeScript: no React, no browser APIs.
 *
 * The view is W×H; the panda stays at PANDA_Y and the world scrolls down as
 * it climbs. `step` updates the state it is given in place (60 times a
 * second); nothing else is touched. Seeded randomness.
 */

export const W = 480;
export const H = 780;
export const STEP = 1 / 60;

export const PANDA_Y = H * 0.72;
export const PANDA_R = 20;
export const BALLOON_R = 27;
/** How far above the panda the balloon floats (string length). */
export const STRING = 74;
const MOVE_SPEED = 820;
const SWAT_TIME = 0.2;
const SWAT_GAP = 0.5;
export const SWAT_R = 62;
const START_RISE = 95;
const MAX_RISE = 250;
/** Pixels per metre, for the height shown. */
export const PX_PER_M = 40;
export const POINTS = { star: 10, swat: 25 } as const;

export interface Input {
  /** Where the pointer wants the panda (null: no pointer). */
  target: number | null;
  left: boolean;
  right: boolean;
  swat: boolean;
}
export const NO_INPUT: Input = {
  target: null,
  left: false,
  right: false,
  swat: false,
};

export type Thing =
  /** A bamboo wall across the sky with a gap (which may slide side to side). */
  | {
      id: number;
      kind: "wall";
      y: number;
      h: number;
      gap: number;
      gapX: number;
      baseX: number;
      slide: number;
      slideSpeed: number;
      phase: number;
    }
  | {
      id: number;
      kind: "pinwheel";
      x: number;
      y: number;
      len: number;
      a: number;
      spin: number;
    }
  | {
      id: number;
      kind: "bird" | "acorn";
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      knocked: boolean;
      a: number;
      spin: number;
    }
  | { id: number; kind: "star"; x: number; y: number; taken: boolean };

export type FloatEvent =
  | { type: "swat" }
  | { type: "knock"; x: number; y: number; kind: "bird" | "acorn" }
  | { type: "star"; x: number; y: number }
  | { type: "pop"; x: number; y: number; by: Thing["kind"] }
  | { type: "milestone"; metres: number };

export interface State {
  phase: "ready" | "play" | "over";
  time: number;
  /** Pixels climbed. */
  height: number;
  bonus: number;
  rise: number;
  panda: { x: number; vx: number };
  balloon: { x: number; y: number; vx: number };
  swat: { active: number; cooldown: number; held: boolean };
  things: Thing[];
  /** Height at which the next pattern starts (in climbed pixels). */
  nextAt: number;
  rng: number;
  nextId: number;
  /** Seconds since the pop (for the fall). */
  fallen: number;
  events: FloatEvent[];
}

/* ---------------- helpers ---------------- */

function random(s: State) {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (s: State, lo: number, hi: number) =>
  lo + (hi - lo) * random(s);
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

export const metres = (s: State) => Math.floor(s.height / PX_PER_M);
export const score = (s: State) => metres(s) + s.bonus;

/** Balloon centre (it trails the panda a little). */
export const balloonPos = (s: State) => ({ x: s.balloon.x, y: s.balloon.y });

export function circleRect(
  cx: number,
  cy: number,
  r: number,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const px = clamp(cx, x, x + w);
  const py = clamp(cy, y, y + h);
  return (cx - px) ** 2 + (cy - py) ** 2 < r * r;
}

export function circleSegment(
  cx: number,
  cy: number,
  r: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = clamp(
    ((cx - ax) * dx + (cy - ay) * dy) / (dx * dx + dy * dy || 1),
    0,
    1,
  );
  const px = ax + dx * t;
  const py = ay + dy * t;
  return (cx - px) ** 2 + (cy - py) ** 2 < r * r;
}

export function pinwheelEnds(p: {
  x: number;
  y: number;
  len: number;
  a: number;
}) {
  const c = Math.cos(p.a) * (p.len / 2);
  const sn = Math.sin(p.a) * (p.len / 2);
  return { ax: p.x - c, ay: p.y - sn, bx: p.x + c, by: p.y + sn };
}

/* ---------------- set-up ---------------- */

export function newGame(seed: number): State {
  return {
    phase: "ready",
    time: 0,
    height: 0,
    bonus: 0,
    rise: START_RISE,
    panda: { x: W / 2, vx: 0 },
    balloon: { x: W / 2, y: PANDA_Y - STRING, vx: 0 },
    swat: { active: 0, cooldown: 0, held: false },
    things: [],
    nextAt: 260,
    rng: seed | 0,
    nextId: 1,
    fallen: 0,
    events: [],
  };
}

/* ---------------- patterns ---------------- */

/** How hard things are at this height (0 at the start, 1 by about 1,000 m). */
const level = (s: State) => Math.min(1, s.height / (PX_PER_M * 1000));

function spawn(s: State) {
  const d = level(s);
  const y = -60;
  const roll = random(s);
  const id = () => s.nextId++;
  const wall = (gapX: number, gap: number, yy: number, slide = 0) => {
    const x = clamp(gapX, gap / 2 + slide + 20, W - gap / 2 - slide - 20);
    s.things.push({
      id: id(),
      kind: "wall",
      y: yy,
      h: 22,
      gap,
      gapX: x,
      baseX: x,
      slide,
      slideSpeed: between(s, 1, 1.8),
      phase: random(s) * 6,
    });
  };
  const gap = 170 - d * 50;
  if (roll < 0.3) {
    // A bamboo wall with a gap, sometimes sliding side to side.
    const gx = between(s, gap / 2 + 30, W - gap / 2 - 30);
    wall(gx, gap, y, random(s) < 0.2 + d * 0.5 ? between(s, 40, 90) : 0);
    if (random(s) < 0.6)
      s.things.push({ id: id(), kind: "star", x: gx, y: y - 40, taken: false });
    s.nextAt = s.height + between(s, 240, 320) - d * 60;
  } else if (roll < 0.48) {
    // Zigzag: two walls with gaps on opposite sides.
    const left = between(s, gap / 2 + 30, W / 2 - 20);
    const right = between(s, W / 2 + 20, W - gap / 2 - 30);
    const first = random(s) < 0.5;
    wall(first ? left : right, gap + 10, y);
    wall(first ? right : left, gap + 10, y - 190);
    s.nextAt = s.height + 430 - d * 60;
  } else if (roll < 0.66) {
    // A spinning pinwheel.
    const len = 150 + d * 60;
    s.things.push({
      id: id(),
      kind: "pinwheel",
      x: between(s, 110, W - 110),
      y,
      len,
      a: random(s) * Math.PI,
      spin: (random(s) < 0.5 ? -1 : 1) * between(s, 1.2, 2 + d * 1.5),
    });
    s.things.push({
      id: id(),
      kind: "star",
      x: random(s) < 0.5 ? 50 : W - 50,
      y,
      taken: false,
    });
    s.nextAt = s.height + between(s, 250, 320) - d * 50;
  } else if (roll < 0.84) {
    // Birds crossing (swat them away).
    const n = 1 + Math.floor(random(s) * (2 + d * 2));
    for (let i = 0; i < n; i++) {
      const fromLeft = random(s) < 0.5;
      s.things.push({
        id: id(),
        kind: "bird",
        x: fromLeft ? -30 : W + 30,
        y: y - i * 70,
        vx: (fromLeft ? 1 : -1) * between(s, 70, 120 + d * 80),
        vy: 0,
        r: 14,
        knocked: false,
        a: 0,
        spin: 0,
      });
    }
    s.nextAt = s.height + 200 + n * 50 - d * 40;
  } else {
    // Acorns dropping from a branch above.
    const n = 2 + Math.floor(random(s) * (2 + d * 3));
    for (let i = 0; i < n; i++) {
      s.things.push({
        id: id(),
        kind: "acorn",
        x: between(s, 40, W - 40),
        y: y - i * 90 - random(s) * 40,
        vx: 0,
        vy: between(s, 60, 120 + d * 90),
        r: 11,
        knocked: false,
        a: 0,
        spin: 0,
      });
    }
    s.nextAt = s.height + 220 + n * 60 - d * 40;
  }
}

/* ---------------- the step ---------------- */

export function step(s: State, input: Input) {
  const dt = STEP;
  s.time += dt;
  if (s.phase === "over") {
    s.fallen += dt;
    return;
  }

  // Steering: glide toward the pointer, or move with the keys.
  const before = s.panda.x;
  if (input.target !== null) {
    const want = clamp(input.target, PANDA_R + 4, W - PANDA_R - 4);
    const d = want - s.panda.x;
    s.panda.x += clamp(
      d * Math.min(1, dt * 14),
      -MOVE_SPEED * dt,
      MOVE_SPEED * dt,
    );
  }
  if (input.left) s.panda.x -= MOVE_SPEED * 0.7 * dt;
  if (input.right) s.panda.x += MOVE_SPEED * 0.7 * dt;
  s.panda.x = clamp(s.panda.x, PANDA_R + 4, W - PANDA_R - 4);
  s.panda.vx = (s.panda.x - before) / dt;
  // The balloon follows on its string like a spring.
  const pull = (s.panda.x - s.balloon.x) * 60 - s.balloon.vx * 9;
  s.balloon.vx += pull * dt;
  s.balloon.x = clamp(
    s.balloon.x + s.balloon.vx * dt,
    BALLOON_R,
    W - BALLOON_R,
  );
  const lean = s.balloon.x - s.panda.x;
  s.balloon.y = PANDA_Y - Math.sqrt(Math.max(0, STRING * STRING - lean * lean));

  // Swat with the free paw.
  s.swat.active = Math.max(0, s.swat.active - dt);
  s.swat.cooldown = Math.max(0, s.swat.cooldown - dt);
  if (input.swat && !s.swat.held && s.swat.cooldown <= 0) {
    s.swat.active = SWAT_TIME;
    s.swat.cooldown = SWAT_GAP;
    s.events.push({ type: "swat" });
    if (s.phase === "ready") s.phase = "play";
  }
  s.swat.held = input.swat;
  if (s.phase === "ready") {
    if (
      input.left ||
      input.right ||
      (input.target !== null && Math.abs(input.target - W / 2) > 8)
    )
      s.phase = "play";
    else return;
  }

  // Climb.
  const fall = s.rise * dt;
  s.height += fall;
  s.rise = Math.min(MAX_RISE, START_RISE + (s.height / PX_PER_M) * 0.22);
  if (
    Math.floor((s.height - fall) / (PX_PER_M * 100)) <
    Math.floor(s.height / (PX_PER_M * 100))
  )
    s.events.push({ type: "milestone", metres: metres(s) });
  if (s.height >= s.nextAt) spawn(s);

  const paw = swatCentre(s);
  for (const t of s.things) {
    t.y += fall;
    if (t.kind === "wall") {
      if (t.slide)
        t.gapX = t.baseX + Math.sin(s.time * t.slideSpeed + t.phase) * t.slide;
    } else if (t.kind === "pinwheel") t.a += t.spin * dt;
    else if (t.kind === "bird" || t.kind === "acorn") {
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      if (t.knocked) {
        t.vy += 900 * dt;
        t.a += t.spin * dt;
      } else if (t.kind === "bird")
        t.y += Math.sin(s.time * 6 + t.id) * 20 * dt;
      // The paw knocks small things away.
      if (
        !t.knocked &&
        s.swat.active > 0 &&
        (t.x - paw.x) ** 2 + (t.y - paw.y) ** 2 < (SWAT_R + t.r) ** 2
      ) {
        const dx = t.x - paw.x;
        const dy = t.y - paw.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        t.knocked = true;
        t.vx = (dx / len) * 520 + (dx >= 0 ? 120 : -120);
        t.vy = Math.min(-200, (dy / len) * 520 - 260);
        t.spin = (dx >= 0 ? 1 : -1) * 14;
        s.bonus += POINTS.swat;
        s.events.push({ type: "knock", x: t.x, y: t.y, kind: t.kind });
      }
    }
  }
  s.things = s.things.filter(
    (t) =>
      t.y < H + 120 &&
      t.y > -900 &&
      !(
        (t.kind === "bird" || t.kind === "acorn") &&
        (t.x < -80 || t.x > W + 80)
      ),
  );

  // Stars, then anything that pops the balloon or knocks the panda.
  const b = s.balloon;
  for (const t of s.things) {
    if (t.kind === "star" && !t.taken) {
      const near =
        (t.x - b.x) ** 2 + (t.y - b.y) ** 2 < (BALLOON_R + 14) ** 2 ||
        (t.x - s.panda.x) ** 2 + (t.y - PANDA_Y) ** 2 < (PANDA_R + 14) ** 2;
      if (near) {
        t.taken = true;
        s.bonus += POINTS.star;
        s.events.push({ type: "star", x: t.x, y: t.y });
      }
    }
  }
  const hit = s.things.find(
    (t) =>
      hurts(t, b.x, b.y, BALLOON_R - 3) ||
      hurts(t, s.panda.x, PANDA_Y, PANDA_R - 3),
  );
  if (hit) {
    s.phase = "over";
    s.events.push({ type: "pop", x: b.x, y: b.y, by: hit.kind });
  }
}

export function swatCentre(s: State) {
  return {
    x: s.balloon.x + (s.panda.vx > 0 ? 6 : -6),
    y: s.balloon.y - BALLOON_R - 10,
  };
}

function hurts(t: Thing, cx: number, cy: number, r: number) {
  switch (t.kind) {
    case "wall":
      return (
        circleRect(cx, cy, r, -10, t.y, t.gapX - t.gap / 2 + 10, t.h) ||
        circleRect(
          cx,
          cy,
          r,
          t.gapX + t.gap / 2,
          t.y,
          W - (t.gapX + t.gap / 2) + 10,
          t.h,
        )
      );
    case "pinwheel": {
      const e = pinwheelEnds(t);
      const e2 = pinwheelEnds({ ...t, a: t.a + Math.PI / 2 });
      return (
        circleSegment(cx, cy, r + 6, e.ax, e.ay, e.bx, e.by) ||
        circleSegment(cx, cy, r + 6, e2.ax, e2.ay, e2.bx, e2.by) ||
        (cx - t.x) ** 2 + (cy - t.y) ** 2 < (r + 10) ** 2
      );
    }
    case "bird":
    case "acorn":
      return !t.knocked && (cx - t.x) ** 2 + (cy - t.y) ** 2 < (r + t.r) ** 2;
    default:
      return false;
  }
}

/**
 * Panda Sling physics: blocks, pandas and slung stones in a side view. A small
 * rigid-body solver (boxes and circles, friction, stacking) in plain TypeScript.
 *
 * Deterministic on every device and on the room server: a fixed time step,
 * bodies in a fixed order, and only + - * / and Math.sqrt. Turns are kept as a
 * (cos, sin) pair, so no Math.sin or Math.cos is needed. A shot replayed from
 * its inputs ends exactly the same.
 *
 * Units: the world is WORLD_W wide; y grows down and the ground is at GROUND.
 */

export const WORLD_W = 150;
export const GROUND = 80;
export const STEP = 1 / 90;
export const GRAVITY = 50;
export const MAX_SPEED = 86;
const MIN_SPEED = 22;
export const SLING_H = 12;
const MAX_STEPS = 90 * 7;
const ITERATIONS = 8;
/** A side goes back to sleep after this many quiet steps. */
const QUIET = 18;

export type Side = 0 | 1;
export type Material = "bamboo" | "wood" | "stone";
export type Ammo = "boulder" | "triple" | "cracker";

export interface Body {
  id: number;
  kind: "block" | "panda" | "rock";
  side: Side;
  mat?: Material;
  x: number;
  y: number;
  /** Turn, as cosine and sine. */
  c: number;
  s: number;
  /** Half width and half height (blocks), or the radius (pandas and rocks). */
  w: number;
  h: number;
  hp: number;
}

export interface Launch {
  side: Side;
  dx: number;
  dy: number;
  /** 0–1 */
  power: number;
  ammo: Ammo;
}

export interface SimEvent {
  step: number;
  kind: "hit" | "break" | "ko" | "boom" | "split";
  x: number;
  y: number;
  speed: number;
  mat?: Material;
  side?: Side;
}

export interface SimResult {
  /** Blocks and pandas still standing (rocks are cleared away). */
  bodies: Body[];
  /** Pandas knocked out, by side. */
  kos: [number, number];
  broken: number;
  steps: number;
  events: SimEvent[];
  /** Every body that appears in the frames: the start, then the slung rocks. */
  cast?: Body[];
  /** frames[k] holds x, y, c, s, hp for cast[i] at 5i (x is NaN when absent). */
  frames?: Float64Array[];
}

export const PANDA_R = 3.3;
export const PANDA_HP = 100;
export const MATERIALS: Record<Material, { density: number; hp: number }> = {
  bamboo: { density: 0.45, hp: 70 },
  wood: { density: 0.8, hp: 150 },
  stone: { density: 1.7, hp: 420 },
};
const ROCKS: Record<Ammo, { r: number; density: number }> = {
  boulder: { r: 2.5, density: 3 },
  triple: { r: 2.2, density: 2.6 },
  cracker: { r: 2.2, density: 1.6 },
};
const SPLIT = { r: 1.7, density: 3 };
/** 9 degrees, for the outer two of a split. */
const SPLIT_C = 0.9876883405951378;
const SPLIT_S = 0.15643446504023087;
const BLAST_R = 16;
const TUMBLE = 0.13;
const FRICTION = 0.62;

/** Where a side's stone leaves the sling. */
export const slingAt = (side: Side) => ({ x: side === 0 ? 42 : WORLD_W - 42, y: GROUND - SLING_H });
/** 1 for the left side (throws right), -1 for the right side. */
export const facing = (side: Side) => (side === 0 ? 1 : -1);
export const launchSpeed = (power: number) => MIN_SPEED + (MAX_SPEED - MIN_SPEED) * Math.min(1, Math.max(0, power));
export const shotMs = (steps: number) => Math.round(steps * STEP * 1000);

interface Live extends Body {
  vx: number;
  vy: number;
  av: number;
  im: number;
  ii: number;
  /** Radius of the circle around the body, for a quick reject. */
  reach: number;
  awake: boolean;
  gone: boolean;
  ammo?: Ammo;
  born: number;
  slow: number;
  /** The step of a rock's first hit (0: still flying). */
  hitAt: number;
  touching: boolean;
}

interface Contact {
  a: Live;
  /** null is the ground. */
  b: Live | null;
  nx: number;
  ny: number;
  rax: number;
  ray: number;
  rbx: number;
  rby: number;
  mn: number;
  mt: number;
  bias: number;
  jn: number;
  jt: number;
}

function wake(b: Live) {
  b.awake = true;
}

function toLive(b: Body, density: number): Live {
  const round = b.kind !== "block";
  const mass = (round ? 3.14159 * b.w * b.w : 4 * b.w * b.h) * density;
  const inertia = round ? 0.5 * mass * b.w * b.w : (mass * (b.w * b.w + b.h * b.h)) / 3;
  return {
    ...b,
    vx: 0,
    vy: 0,
    av: 0,
    im: 1 / mass,
    ii: 1 / inertia,
    reach: round ? b.w : Math.sqrt(b.w * b.w + b.h * b.h),
    awake: false,
    gone: false,
    born: 0,
    slow: 0,
    hitAt: 0,
    touching: false,
  };
}

/** Run one shot until everything is still. `record` keeps a frame every that many steps. */
/** `stir` wakes both castles at once (tests use it to check that they stand by themselves). */
export function simulate(start: readonly Body[], launch: Launch, record = 0, stir = false): SimResult {
  const all: Live[] = start.map((b) => toLive(b, b.kind === "panda" ? 1 : MATERIALS[b.mat!].density));
  const events: SimEvent[] = [];
  const frames: Float64Array[] = [];
  const kos: [number, number] = [0, 0];
  let broken = 0;
  let nextId = 1000;
  let step = 0;

  const addRock = (x: number, y: number, vx: number, vy: number, r: number, density: number, ammo?: Ammo) => {
    const rock = toLive({ id: nextId++, kind: "rock", side: launch.side, x, y, c: 1, s: 0, w: r, h: r, hp: 1 }, density);
    rock.vx = vx;
    rock.vy = vy;
    rock.awake = true;
    rock.ammo = ammo;
    rock.born = step;
    all.push(rock);
  };
  const from = slingAt(launch.side);
  const len = Math.sqrt(launch.dx * launch.dx + launch.dy * launch.dy) || 1;
  const v0 = launchSpeed(launch.power);
  addRock(from.x, from.y, (launch.dx / len) * v0, (launch.dy / len) * v0, ROCKS[launch.ammo].r, ROCKS[launch.ammo].density, launch.ammo);

  const snap = () => {
    const f = new Float64Array(all.length * 5);
    all.forEach((b, i) => {
      f[i * 5] = b.gone ? NaN : b.x;
      f[i * 5 + 1] = b.y;
      f[i * 5 + 2] = b.c;
      f[i * 5 + 3] = b.s;
      f[i * 5 + 4] = b.hp;
    });
    frames.push(f);
  };
  if (record) snap();

  /** Something in a castle was disturbed: the whole castle may move. */
  const rouse = (side: Side) => {
    for (const b of all) if (!b.gone && b.side === side && b.kind !== "rock") wake(b);
  };

  const hurt = (b: Live, amount: number, speed: number) => {
    if (b.gone || b.kind === "rock" || amount <= 0) return;
    b.hp -= amount;
    if (b.hp > 0) return;
    b.gone = true;
    if (b.kind === "panda") {
      kos[b.side]++;
      events.push({ step, kind: "ko", x: b.x, y: b.y, speed, side: b.side });
    } else {
      broken++;
      events.push({ step, kind: "break", x: b.x, y: b.y, speed, mat: b.mat });
    }
    rouse(b.side);
  };

  const explode = (rock: Live) => {
    rock.gone = true;
    events.push({ step, kind: "boom", x: rock.x, y: rock.y, speed: 60 });
    for (const b of all.slice()) {
      if (b.gone || b.kind === "rock") continue;
      const dx = b.x - rock.x;
      const dy = b.y - rock.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
      // Big blocks are hit from their nearest edge, roughly.
      const near = Math.max(0, d - (b.kind === "panda" ? b.w : Math.min(b.w, b.h) * 1.5));
      if (near >= BLAST_R) continue;
      rouse(b.side);
      const k = 1 - near / BLAST_R;
      const push = Math.min(75, 2600 * k * b.im);
      b.vx += (dx / d) * push;
      b.vy += (dy / d) * push - 8 * k;
      b.av += (dx > 0 ? 1 : -1) * k * 1.5;
      hurt(b, k * k * (b.kind === "panda" ? 115 : 175), 60);
    }
  };

  if (stir) for (const b of all) wake(b);
  let quiet: [number, number] = [0, 0];
  for (; step < MAX_STEPS; step++) {
    // Rocks: split, tire and leave.
    let flying = false;
    for (const b of all.slice()) {
      if (b.gone || b.kind !== "rock") continue;
      const age = step - b.born;
      if (b.ammo === "triple" && b.vy >= 0 && age > 20) {
        b.gone = true;
        events.push({ step, kind: "split", x: b.x, y: b.y, speed: 40 });
        for (const k of [-1, 0, 1]) {
          const c = k === 0 ? 1 : SPLIT_C;
          const s = k * SPLIT_S;
          addRock(b.x, b.y, b.vx * c - b.vy * s, b.vx * s + b.vy * c + k * 3, SPLIT.r, SPLIT.density);
        }
        flying = true;
        continue;
      }
      const sp2 = b.vx * b.vx + b.vy * b.vy;
      b.slow = sp2 < 25 ? b.slow + 1 : 0;
      if (b.slow > 20 || (b.hitAt > 0 && step - b.hitAt > 90 * 2) || b.x < -30 || b.x > WORLD_W + 30 || age > 90 * 6) b.gone = true;
      else flying = true;
    }
    const roused = all.some((b) => b.awake && !b.gone && b.kind !== "rock");
    if (!flying && !roused) break;

    for (const b of all) if (b.awake && !b.gone) b.vy += GRAVITY * STEP;

    const contacts: Contact[] = [];
    const n = all.length;
    for (let i = 0; i < n; i++) {
      const a = all[i];
      if (a.gone) continue;
      if (a.awake && a.y + a.reach > GROUND) touchGround(a, contacts);
      for (let j = i + 1; j < n; j++) {
        const b = all[j];
        if (b.gone || (!a.awake && !b.awake)) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const reach = a.reach + b.reach;
        if (dx * dx + dy * dy > reach * reach) continue;
        const before = contacts.length;
        touch(a, b, contacts);
        if (contacts.length > before && a.awake !== b.awake) {
          // A rock (or a falling block) hits a sleeping castle.
          rouse(a.awake ? b.side : a.side);
        }
      }
    }

    // Prepare: how hard is each hit, and does it hurt?
    let bang: Live | null = null;
    for (const k of contacts) {
      const { a, b } = k;
      const rvx = a.vx - k.ray * a.av - (b ? b.vx - k.rby * b.av : 0);
      const rvy = a.vy + k.rax * a.av - (b ? b.vy + k.rbx * b.av : 0);
      const vn = -(rvx * k.nx + rvy * k.ny);
      a.touching = true;
      if (b) b.touching = true;
      if (a.kind === "rock" && a.hitAt === 0) a.hitAt = step + 1;
      if (b?.kind === "rock" && b.hitAt === 0) b.hitAt = step + 1;
      const ima = a.im;
      const imb = b ? b.im : 0;
      const ran = k.rax * k.ny - k.ray * k.nx;
      const rbn = b ? k.rbx * k.ny - k.rby * k.nx : 0;
      const rat = k.rax * k.nx + k.ray * k.ny;
      const rbt = b ? k.rbx * k.nx + k.rby * k.ny : 0;
      k.mn = 1 / (ima + imb + ran * ran * a.ii + (b ? rbn * rbn * b.ii : 0));
      k.mt = 1 / (ima + imb + rat * rat * a.ii + (b ? rbt * rbt * b.ii : 0));
      if (vn > 9) {
        k.bias += vn * 0.18;
        const blow = (vn - 9) / (ima + imb);
        if (a.ammo === "cracker") bang = a;
        else if (b?.ammo === "cracker") bang = b;
        else {
          const dmg = blow / 9;
          // Pandas are soft: tumbles and falling blocks hurt far less than a stone.
          const soft = a.kind === "rock" || b?.kind === "rock" ? 0.75 : TUMBLE;
          hurt(a, a.kind === "panda" ? dmg * soft : dmg, vn);
          if (b) hurt(b, b.kind === "panda" ? dmg * soft : dmg, vn);
        }
        if (vn > 14) events.push({ step, kind: "hit", x: a.x + k.rax, y: a.y + k.ray, speed: vn, mat: b?.mat ?? a.mat });
      }
    }
    if (bang) explode(bang);

    for (let it = 0; it < ITERATIONS; it++) {
      for (const k of contacts) {
        const { a, b } = k;
        if (a.gone || b?.gone) continue;
        let rvx = a.vx - k.ray * a.av;
        let rvy = a.vy + k.rax * a.av;
        if (b) {
          rvx -= b.vx - k.rby * b.av;
          rvy -= b.vy + k.rbx * b.av;
        }
        const vn = rvx * k.nx + rvy * k.ny;
        const jn0 = k.jn;
        k.jn = Math.max(0, jn0 + (k.bias - vn) * k.mn);
        const dn = k.jn - jn0;
        const vt = -rvx * k.ny + rvy * k.nx;
        const jt0 = k.jt;
        const max = FRICTION * k.jn;
        k.jt = Math.max(-max, Math.min(max, jt0 - vt * k.mt));
        const dt = k.jt - jt0;
        const px = k.nx * dn - k.ny * dt;
        const py = k.ny * dn + k.nx * dt;
        a.vx += px * a.im;
        a.vy += py * a.im;
        a.av += (k.rax * py - k.ray * px) * a.ii;
        if (b) {
          b.vx -= px * b.im;
          b.vy -= py * b.im;
          b.av -= (k.rbx * py - k.rby * px) * b.ii;
        }
      }
    }

    const busy: [boolean, boolean] = [false, false];
    for (const b of all) {
      if (!b.awake || b.gone) continue;
      if (b.kind !== "rock") {
        b.vx *= 0.998;
        // Pandas don't roll far: they sit down.
        b.av *= b.kind === "panda" ? (b.touching ? 0.86 : 0.97) : 0.99;
        if (b.kind === "panda" && b.touching) b.vx *= 0.985;
        // Late in a shot, slow leftovers settle quickly.
        if (step > 90 * 4 && b.touching && b.vx * b.vx + b.vy * b.vy < 60) {
          b.vx *= 0.94;
          b.av *= 0.94;
        }
        if (b.vx * b.vx + b.vy * b.vy > 3 || b.av * b.av > 0.03) busy[b.side] = true;
      } else if (b.touching) b.av *= 0.96;
      b.touching = false;
      b.x += b.vx * STEP;
      b.y += b.vy * STEP;
      const da = b.av * STEP;
      const c = b.c - b.s * da;
      const s = b.s + b.c * da;
      const l = Math.sqrt(c * c + s * s);
      b.c = c / l;
      b.s = s / l;
      if (b.kind !== "rock" && (b.x < -12 || b.x > WORLD_W + 12)) hurt(b, 1e6, 20);
    }
    // A castle that has been still for a moment goes to sleep.
    for (const side of [0, 1] as Side[]) {
      quiet[side] = busy[side] ? 0 : quiet[side] + 1;
      if (quiet[side] < QUIET) continue;
      for (const b of all) {
        if (b.kind === "rock" || b.side !== side) continue;
        b.awake = false;
        b.vx = 0;
        b.vy = 0;
        b.av = 0;
      }
    }
    if (record && (step + 1) % record === 0) snap();
  }
  if (record) snap();
  quiet = [0, 0];

  return {
    bodies: all.filter((b) => !b.gone && b.kind !== "rock").map(({ id, kind, side, mat, x, y, c, s, w, h, hp }) => ({ id, kind, side, ...(mat ? { mat } : {}), x, y, c, s, w, h, hp })),
    kos,
    broken,
    steps: step + 1,
    events,
    ...(record ? { cast: all.map(({ id, kind, side, mat, x, y, c, s, w, h, hp }) => ({ id, kind, side, mat, x, y, c, s, w, h, hp })), frames } : {}),
  };
}

// ---------------------------------------------------------------- contacts

const SLOP = 0.04;

/** Normal (nx, ny) points from b towards a. */
function add(out: Contact[], a: Live, b: Live | null, px: number, py: number, nx: number, ny: number, depth: number) {
  out.push({
    a,
    b,
    nx,
    ny,
    rax: px - a.x,
    ray: py - a.y,
    rbx: b ? px - b.x : 0,
    rby: b ? py - b.y : 0,
    mn: 0,
    mt: 0,
    bias: Math.min(14, Math.max(0, depth - SLOP) * 0.16 * (1 / STEP)),
    jn: 0,
    jt: 0,
  });
}

function touchGround(a: Live, out: Contact[]) {
  if (a.kind !== "block") {
    if (a.y + a.w > GROUND) add(out, a, null, a.x, GROUND, 0, -1, a.y + a.w - GROUND);
    return;
  }
  for (const [sx, sy] of CORNERS) {
    const x = a.x + sx * a.w * a.c - sy * a.h * a.s;
    const y = a.y + sx * a.w * a.s + sy * a.h * a.c;
    if (y > GROUND) add(out, a, null, x, y, 0, -1, y - GROUND);
  }
}
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

function touch(a: Live, b: Live, out: Contact[]) {
  if (a.kind === "block" && b.kind === "block") boxBox(a, b, out);
  else if (a.kind === "block") boxCircle(a, b, out);
  else if (b.kind === "block") boxCircle(b, a, out);
  else {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const depth = a.w + b.w - d;
    if (depth <= 0) return;
    const nx = d > 0 ? dx / d : 0;
    const ny = d > 0 ? dy / d : -1;
    add(out, a, b, b.x + nx * b.w, b.y + ny * b.w, nx, ny, depth);
  }
}

function boxCircle(box: Live, o: Live, out: Contact[]) {
  const dx = o.x - box.x;
  const dy = o.y - box.y;
  const lx = dx * box.c + dy * box.s;
  const ly = -dx * box.s + dy * box.c;
  let qx = Math.max(-box.w, Math.min(box.w, lx));
  let qy = Math.max(-box.h, Math.min(box.h, ly));
  let nx = lx - qx;
  let ny = ly - qy;
  let d = Math.sqrt(nx * nx + ny * ny);
  let depth = o.w - d;
  if (depth <= 0) return;
  if (d < 1e-9) {
    // Centre inside the box: push out of the nearest face.
    const gx = box.w - Math.abs(lx);
    const gy = box.h - Math.abs(ly);
    if (gx < gy) {
      nx = lx < 0 ? -1 : 1;
      ny = 0;
      qx = nx * box.w;
      depth = o.w + gx;
    } else {
      nx = 0;
      ny = ly < 0 ? -1 : 1;
      qy = ny * box.h;
      depth = o.w + gy;
    }
    d = 1;
  }
  nx /= d;
  ny /= d;
  const wx = nx * box.c - ny * box.s;
  const wy = nx * box.s + ny * box.c;
  add(out, o, box, box.x + qx * box.c - qy * box.s, box.y + qx * box.s + qy * box.c, wx, wy, depth);
}

/** Separating axes, then clip the touching edge: up to two contact points. */
function boxBox(a: Live, b: Live, out: Contact[]) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  // b's axes seen from a.
  const c = a.c * b.c + a.s * b.s;
  const s = a.c * b.s - a.s * b.c;
  const ac = Math.abs(c);
  const as = Math.abs(s);
  const ax = dx * a.c + dy * a.s;
  const ay = -dx * a.s + dy * a.c;
  const bx = dx * b.c + dy * b.s;
  const by = -dx * b.s + dy * b.c;
  const p0 = a.w + b.w * ac + b.h * as - Math.abs(ax);
  if (p0 <= 0) return;
  const p1 = a.h + b.w * as + b.h * ac - Math.abs(ay);
  if (p1 <= 0) return;
  const p2 = b.w + a.w * ac + a.h * as - Math.abs(bx);
  if (p2 <= 0) return;
  const p3 = b.h + a.w * as + a.h * ac - Math.abs(by);
  if (p3 <= 0) return;
  // Prefer the earlier axis unless another is clearly shallower (keeps stacks steady).
  let axis = 0;
  let best = p0;
  if (p1 < best * 0.98 - 0.005) {
    axis = 1;
    best = p1;
  }
  if (p2 < best * 0.98 - 0.005) {
    axis = 2;
    best = p2;
  }
  if (p3 < best * 0.98 - 0.005) axis = 3;

  // The box whose face is touched, and the one whose corners touch it.
  const face = axis < 2 ? a : b;
  const other = axis < 2 ? b : a;
  const alongX = axis % 2 === 0;
  const off = axis === 0 ? ax : axis === 1 ? ay : axis === 2 ? -bx : -by;
  const sign = off < 0 ? -1 : 1;
  const nx = sign * (alongX ? face.c : -face.s);
  const ny = sign * (alongX ? face.s : face.c);
  const tx = -ny;
  const ty = nx;
  const depthTo = alongX ? face.w : face.h;
  const half = alongX ? face.h : face.w;

  // The other box's edge most against the normal.
  const ox = nx * other.c + ny * other.s;
  const oy = -nx * other.s + ny * other.c;
  let e: [number, number, number, number];
  if (Math.abs(ox) > Math.abs(oy)) {
    const x = ox > 0 ? -other.w : other.w;
    e = [x, -other.h, x, other.h];
  } else {
    const y = oy > 0 ? -other.h : other.h;
    e = [-other.w, y, other.w, y];
  }
  let x1 = other.x + e[0] * other.c - e[1] * other.s;
  let y1 = other.y + e[0] * other.s + e[1] * other.c;
  let x2 = other.x + e[2] * other.c - e[3] * other.s;
  let y2 = other.y + e[2] * other.s + e[3] * other.c;
  // Clip it to the touched face's width.
  let t1 = (x1 - face.x) * tx + (y1 - face.y) * ty;
  let t2 = (x2 - face.x) * tx + (y2 - face.y) * ty;
  if (t1 > t2) {
    [x1, y1, t1, x2, y2, t2] = [x2, y2, t2, x1, y1, t1];
  }
  if (t2 < -half || t1 > half) return;
  const span = t2 - t1;
  const ex = x2 - x1;
  const ey = y2 - y1;
  if (span > 1e-9 && t2 > half) {
    x2 = x1 + (ex * (half - t1)) / span;
    y2 = y1 + (ey * (half - t1)) / span;
  }
  if (span > 1e-9 && t1 < -half) {
    x1 += (ex * (-half - t1)) / span;
    y1 += (ey * (-half - t1)) / span;
  }
  for (const [x, y] of [
    [x1, y1],
    [x2, y2],
  ]) {
    const depth = depthTo - ((x - face.x) * nx + (y - face.y) * ny);
    // `add` wants the normal pointing at its first body.
    if (depth > 0) add(out, other, face, x, y, nx, ny, depth);
  }
}

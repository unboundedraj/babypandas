/**
 * Panda Tanks: two little tanks in a walled bamboo courtyard. Shells bounce
 * off the walls (and can hit their own tank), so aim off the walls. A hit
 * wins the round; first to the target wins the match.
 *
 * Plain TypeScript, no React or browser APIs. The world steps at a fixed
 * 60 Hz and changes the state in place (it runs every frame); everything is
 * deterministic, so the online host's world and a test's world agree.
 * Field: 960 × 600, y down, a grid of 40 px cells.
 */

export const W = 960;
export const H = 600;
export const CELL = 40;
export const COLS = W / CELL; // 24
export const ROWS = H / CELL; // 15
export const STEP = 1 / 60;
export const TANK_R = 15;
export const SHELL_R = 4;
export const SHELL_SPEED = 300;
export const DRIVE = 140;
export const REVERSE = 95;
export const TURN = 3.1;
export const COOLDOWN = 0.38;
export const MAX_SHELLS = 5;
export const SHELL_LIFE = 6;
export const MAX_BOUNCES = 8;
/** Own shells can't hit their tank this soon after firing. */
export const SAFE_TIME = 0.14;
export const ROUND_PAUSE = 1.8;
export const TARGETS = [3, 5, 7] as const;
export type Target = (typeof TARGETS)[number];
export type Seat = 0 | 1;

export interface Input {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  fire: boolean;
}
export const IDLE: Input = { up: false, down: false, left: false, right: false, fire: false };

export interface Tank {
  x: number;
  y: number;
  /** Facing, radians (0 = right). */
  a: number;
  alive: boolean;
  cool: number;
  /** Distance driven, for the tread animation. */
  tread: number;
  /** Driving this step: 1 forward, -1 back, 0 still. */
  moving: number;
}

export interface Shell {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  owner: Seat;
  age: number;
  bounces: number;
}

export type TankEvent =
  | { type: "fire"; seat: Seat; x: number; y: number; a: number }
  | { type: "bounce"; x: number; y: number }
  | { type: "fizzle"; x: number; y: number }
  | { type: "hit"; seat: Seat; by: Seat; x: number; y: number }
  | { type: "round"; winner: Seat | null }
  | { type: "over"; winner: Seat };

export interface State {
  seed: number;
  target: Target;
  round: number;
  map: number;
  /** "play": driving; "pause": after a hit, before the next round; "over": a tank reached the target. */
  phase: "play" | "pause" | "over";
  pause: number;
  scores: [number, number];
  tanks: [Tank, Tank];
  shells: Shell[];
  nextId: number;
  time: number;
  winner: Seat | null;
  events: TankEvent[];
}

/*
 * Arenas: the top 7 rows and the middle row; the bottom half is the top half
 * turned round (point symmetry), so both sides are the same. "#" wall, "A"
 * the first tank's spawn (the second spawns at the mirrored cell).
 */
const HALVES: string[][] = [
  [
    "########################",
    "#A.....................#",
    "#......####............#",
    "#......#.......###.....#",
    "#......#.........#.....#",
    "#...####.........#.....#",
    "#......................#",
    "#........######........#",
  ],
  [
    "########################",
    "#A...#.................#",
    "#....#....#.......#....#",
    "#....#....#.......#....#",
    "#.........#####...#....#",
    "#..####...........#....#",
    "#......................#",
    "#.....##....##....##...#",
  ],
  [
    "########################",
    "#A.........#...........#",
    "#..###.....#.....###...#",
    "#....#...........#.....#",
    "#....#....####...#.....#",
    "#.........#............#",
    "#..####...#......####..#",
    "#...........##.........#",
  ],
  [
    "########################",
    "#A.....................#",
    "#...##..##..##..##..#..#",
    "#......................#",
    "#..#..##..##..##..##...#",
    "#......................#",
    "#...##..##..##..##..#..#",
    "#......................#",
  ],
];

function build(half: string[]): { walls: boolean[]; spawn: [number, number] } {
  const rows: string[] = half.slice(0, 7).concat([half[7]]);
  // The middle row must itself be symmetric: make it so (left half wins).
  const mid = half[7];
  rows[7] = mid.slice(0, 12) + [...mid.slice(0, 12)].reverse().join("");
  for (let y = 6; y >= 0; y--) rows.push([...half[y]].reverse().join(""));
  const walls: boolean[] = [];
  let spawn: [number, number] = [1, 1];
  rows.forEach((r, y) =>
    [...r].forEach((ch, x) => {
      walls.push(ch === "#");
      if (ch === "A" && y < 7) spawn = [x, y];
    }),
  );
  return { walls, spawn };
}
export const MAPS = HALVES.map(build);

export const wallAt = (map: number, cx: number, cy: number) =>
  cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS || MAPS[map].walls[cy * COLS + cx];

/** Where seat 0 and seat 1 start on a map, facing each other. */
export function spawnOf(map: number, seat: Seat): { x: number; y: number; a: number } {
  const [sx, sy] = MAPS[map].spawn;
  const cx = seat === 0 ? sx : COLS - 1 - sx;
  const cy = seat === 0 ? sy : ROWS - 1 - sy;
  return { x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL, a: seat === 0 ? 0 : Math.PI };
}

function freshTank(map: number, seat: Seat): Tank {
  const s = spawnOf(map, seat);
  return { ...s, alive: true, cool: 0.5, tread: 0, moving: 0 };
}

export function newGame(seed: number, target: Target = 5): State {
  const map = (seed >>> 0) % MAPS.length;
  return {
    seed: seed >>> 0,
    target,
    round: 1,
    map,
    phase: "play",
    pause: 0,
    scores: [0, 0],
    tanks: [freshTank(map, 0), freshTank(map, 1)],
    shells: [],
    nextId: 1,
    time: 0,
    winner: null,
    events: [],
  };
}

/** Pushes a circle out of the walls; returns whether it touched any. */
function pushOut(map: number, p: { x: number; y: number }, r: number): boolean {
  let hit = false;
  const c0 = Math.floor((p.x - r) / CELL);
  const c1 = Math.floor((p.x + r) / CELL);
  const r0 = Math.floor((p.y - r) / CELL);
  const r1 = Math.floor((p.y + r) / CELL);
  for (let cy = r0; cy <= r1; cy++)
    for (let cx = c0; cx <= c1; cx++) {
      if (!wallAt(map, cx, cy)) continue;
      const nx = Math.max(cx * CELL, Math.min(p.x, (cx + 1) * CELL));
      const ny = Math.max(cy * CELL, Math.min(p.y, (cy + 1) * CELL));
      const dx = p.x - nx;
      const dy = p.y - ny;
      const d = Math.hypot(dx, dy);
      if (d < r) {
        hit = true;
        if (d > 1e-6) {
          p.x += (dx / d) * (r - d);
          p.y += (dy / d) * (r - d);
        } else p.y -= r; // centre inside a wall: nudge out
      }
    }
  return hit;
}

/** Whether a circle overlaps a wall. */
export function circleHitsWall(map: number, x: number, y: number, r: number): boolean {
  const c0 = Math.floor((x - r) / CELL);
  const c1 = Math.floor((x + r) / CELL);
  const r0 = Math.floor((y - r) / CELL);
  const r1 = Math.floor((y + r) / CELL);
  for (let cy = r0; cy <= r1; cy++)
    for (let cx = c0; cx <= c1; cx++) {
      if (!wallAt(map, cx, cy)) continue;
      const nx = Math.max(cx * CELL, Math.min(x, (cx + 1) * CELL));
      const ny = Math.max(cy * CELL, Math.min(y, (cy + 1) * CELL));
      if (Math.hypot(x - nx, y - ny) < r) return true;
    }
  return false;
}

/** Drives one tank for one step (also used by the online guest to predict its own tank). */
export function driveTank(map: number, t: Tank, input: Input, other: Tank | null, dt = STEP) {
  if (!t.alive) return;
  const turn = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const go = (input.up ? 1 : 0) - (input.down ? 1 : 0);
  t.a += turn * TURN * dt * (go < 0 ? -1 : 1);
  t.a = Math.atan2(Math.sin(t.a), Math.cos(t.a));
  const speed = go > 0 ? DRIVE : go < 0 ? -REVERSE : 0;
  t.moving = go;
  if (speed) {
    const p = { x: t.x + Math.cos(t.a) * speed * dt, y: t.y + Math.sin(t.a) * speed * dt };
    pushOut(map, p, TANK_R);
    if (other?.alive) {
      const dx = p.x - other.x;
      const dy = p.y - other.y;
      const d = Math.hypot(dx, dy);
      if (d < TANK_R * 2 && d > 1e-6) {
        p.x = other.x + (dx / d) * TANK_R * 2;
        p.y = other.y + (dy / d) * TANK_R * 2;
        pushOut(map, p, TANK_R);
      }
    }
    t.tread += Math.hypot(p.x - t.x, p.y - t.y) * Math.sign(speed);
    t.x = p.x;
    t.y = p.y;
  } else if (turn) t.tread += turn * 0.6;
}

/** The muzzle of a tank (where its shells start). */
export const muzzle = (t: Tank) => ({ x: t.x + Math.cos(t.a) * (TANK_R + 6), y: t.y + Math.sin(t.a) * (TANK_R + 6) });

/** Moves a shell one step, bouncing off walls. Returns true if it bounced. */
export function moveShell(map: number, sh: { x: number; y: number; vx: number; vy: number }, dt = STEP): boolean {
  let bounced = false;
  const sub = 3;
  for (let k = 0; k < sub; k++) {
    const nx = sh.x + (sh.vx * dt) / sub;
    if (circleHitsWall(map, nx, sh.y, SHELL_R)) {
      sh.vx = -sh.vx;
      bounced = true;
    } else sh.x = nx;
    const ny = sh.y + (sh.vy * dt) / sub;
    if (circleHitsWall(map, sh.x, ny, SHELL_R)) {
      sh.vy = -sh.vy;
      bounced = true;
    } else sh.y = ny;
  }
  return bounced;
}

function resetRound(s: State) {
  s.round++;
  s.map = (s.seed + s.round - 1) % MAPS.length;
  s.tanks = [freshTank(s.map, 0), freshTank(s.map, 1)];
  s.shells = [];
  s.phase = "play";
  s.pause = 0;
}

/** One 60 Hz step with both seats' controls. */
export function step(s: State, inputs: [Input, Input]) {
  if (s.phase === "over") return;
  s.time += STEP;
  if (s.phase === "pause") {
    // Shells already in flight keep going while the round's result shows.
    for (const sh of s.shells) moveShell(s.map, sh);
    s.pause -= STEP;
    if (s.pause <= 0) resetRound(s);
    return;
  }
  const [a, b] = s.tanks;
  driveTank(s.map, a, inputs[0], b);
  driveTank(s.map, b, inputs[1], a);

  // Firing.
  for (const seat of [0, 1] as Seat[]) {
    const t = s.tanks[seat];
    t.cool = Math.max(0, t.cool - STEP);
    if (!t.alive || !inputs[seat].fire || t.cool > 0) continue;
    if (s.shells.filter((sh) => sh.owner === seat).length >= MAX_SHELLS) continue;
    const m = muzzle(t);
    // Don't fire from inside a wall (tank pressed against one): the shell starts at the tank instead.
    const start = circleHitsWall(s.map, m.x, m.y, SHELL_R) ? { x: t.x, y: t.y } : m;
    s.shells.push({ id: s.nextId++, x: start.x, y: start.y, vx: Math.cos(t.a) * SHELL_SPEED, vy: Math.sin(t.a) * SHELL_SPEED, owner: seat, age: 0, bounces: 0 });
    t.cool = COOLDOWN;
    s.events.push({ type: "fire", seat, x: m.x, y: m.y, a: t.a });
  }

  // Shells: move, bounce, age out.
  for (const sh of s.shells) {
    sh.age += STEP;
    if (moveShell(s.map, sh)) {
      sh.bounces++;
      s.events.push({ type: "bounce", x: sh.x, y: sh.y });
    }
  }
  // Shells that meet cancel out.
  const gone = new Set<number>();
  for (let i = 0; i < s.shells.length; i++)
    for (let j = i + 1; j < s.shells.length; j++) {
      const p = s.shells[i];
      const q = s.shells[j];
      if (Math.hypot(p.x - q.x, p.y - q.y) < SHELL_R * 2) {
        gone.add(p.id);
        gone.add(q.id);
        s.events.push({ type: "fizzle", x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
      }
    }
  for (const sh of s.shells)
    if (sh.age > SHELL_LIFE || sh.bounces > MAX_BOUNCES) {
      gone.add(sh.id);
      s.events.push({ type: "fizzle", x: sh.x, y: sh.y });
    }

  // Hits.
  const hit: Seat[] = [];
  for (const sh of s.shells) {
    if (gone.has(sh.id)) continue;
    for (const seat of [0, 1] as Seat[]) {
      const t = s.tanks[seat];
      if (!t.alive || hit.includes(seat)) continue;
      if (sh.owner === seat && sh.age < SAFE_TIME) continue;
      if (Math.hypot(sh.x - t.x, sh.y - t.y) < TANK_R + SHELL_R) {
        hit.push(seat);
        gone.add(sh.id);
        s.events.push({ type: "hit", seat, by: sh.owner, x: t.x, y: t.y });
      }
    }
  }
  s.shells = s.shells.filter((sh) => !gone.has(sh.id));
  if (!hit.length) return;
  for (const seat of hit) s.tanks[seat].alive = false;
  const winner: Seat | null = hit.length === 2 ? null : hit[0] === 0 ? 1 : 0;
  if (winner !== null) s.scores[winner]++;
  s.events.push({ type: "round", winner });
  if (winner !== null && s.scores[winner] >= s.target) {
    s.phase = "over";
    s.winner = winner;
    s.events.push({ type: "over", winner });
  } else {
    s.phase = "pause";
    s.pause = ROUND_PAUSE;
  }
}

/** A compact copy of the world for the online guest (numbers rounded). */
export interface Snapshot {
  r: number;
  m: number;
  ph: State["phase"];
  sc: [number, number];
  w: Seat | null;
  t: [number, number, number, number, number, number][];
  s: [number, number, number, number, number, number][];
}
const r1 = (n: number) => Math.round(n * 10) / 10;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function snapshot(s: State): Snapshot {
  return {
    r: s.round,
    m: s.map,
    ph: s.phase,
    sc: [s.scores[0], s.scores[1]],
    w: s.winner,
    t: s.tanks.map((t) => [r1(t.x), r1(t.y), r3(t.a), t.alive ? 1 : 0, r1(t.tread), t.moving]),
    s: s.shells.map((sh) => [sh.id, r1(sh.x), r1(sh.y), r1(sh.vx), r1(sh.vy), sh.owner]),
  };
}

/** Writes a snapshot into a guest's state (keeping its own settings). */
export function applySnapshot(s: State, snap: Snapshot) {
  s.round = snap.r;
  s.map = snap.m;
  s.phase = snap.ph;
  s.scores = [snap.sc[0], snap.sc[1]];
  s.winner = snap.w;
  snap.t.forEach((v, i) => {
    const t = s.tanks[i];
    t.x = v[0];
    t.y = v[1];
    t.a = v[2];
    t.alive = v[3] === 1;
    t.tread = v[4];
    t.moving = v[5];
  });
  s.shells = snap.s.map(([id, x, y, vx, vy, owner]) => ({ id, x, y, vx, vy, owner: owner as Seat, age: 1, bounces: 0 }));
}

/** Checks a snapshot from the network before using it. */
export function parseSnapshot(raw: unknown): Snapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  const num = (n: unknown) => typeof n === "number" && Number.isFinite(n);
  if (!num(v.r) || !num(v.m) || (v.m as number) < 0 || (v.m as number) >= MAPS.length) return null;
  if (v.ph !== "play" && v.ph !== "pause" && v.ph !== "over") return null;
  if (!Array.isArray(v.sc) || v.sc.length !== 2 || !v.sc.every(num)) return null;
  if (v.w !== null && v.w !== 0 && v.w !== 1) return null;
  const rows = (a: unknown, n: number, max: number) => Array.isArray(a) && a.length <= max && a.every((r) => Array.isArray(r) && r.length === n && r.every(num));
  if (!rows(v.t, 6, 2) || (v.t as unknown[]).length !== 2 || !rows(v.s, 6, MAX_SHELLS * 2)) return null;
  return v as unknown as Snapshot;
}

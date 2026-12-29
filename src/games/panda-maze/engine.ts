/**
 * Panda Maze: a panda munches bamboo shoots through a moonlit hedge garden
 * while four night critters hunt it (our own game, maze and characters, in
 * the maze-chase genre). Plain TypeScript: no React, no browser APIs.
 *
 * Tiles are cells of MAZE (col, row). Moving things sit on a tile and slide
 * towards the next one (`p` from 0 to 1); turns are chosen at tile centres.
 * `step(state, input)` advances 1/60 s and updates the state in place.
 * Seeded randomness (the scared critters' wandering, the hedgehog's mood).
 *
 * The critters, each with its own idea of where the panda will be:
 * - Fox: straight for the panda.
 * - Raccoon: three tiles ahead of the panda, to cut it off.
 * - Badger: the far side of the panda from the fox, to close the trap.
 * - Hedgehog: follows from afar, but shy within six tiles (goes home).
 * They take breathers in their home corners now and then. A paper lantern
 * scares them all for a while: then the panda can catch them, and they run
 * back to their den as a pair of eyes.
 */

export const STEP = 1 / 60;

/** Our own garden maze: # hedge, . shoot, o lantern, - den gate, D den, P panda start. Row 9 is a tunnel. */
export const MAZE = [
  "###################",
  "#........#........#",
  "#o##.###.#.###.##o#",
  "#.................#",
  "#.##.#.#####.#.##.#",
  "#....#...#...#....#",
  "####.###.#.###.####",
  "####.#       #.####",
  "####.# ##-## #.####",
  "    .  #DDD#  .    ",
  "####.# ##### #.####",
  "####.#       #.####",
  "####.# ##### #.####",
  "#........#........#",
  "#.##.###.#.###.##.#",
  "#o.#.....P.....#.o#",
  "##.#.#.#####.#.#.##",
  "#....#...#...#....#",
  "#.######.#.######.#",
  "#.................#",
  "###################",
] as const;
export const COLS = MAZE[0].length;
export const ROWS = MAZE.length;
/** Just outside the gate, where critters start their hunt. */
const OUTSIDE = { x: 9, y: 7 };
const DEN = { x: 9, y: 9 };
const PEACH = { x: 9, y: 11 };
export const LIVES = 3;
export const POINTS = { shoot: 10, lantern: 50, critter: 200, peach: 100 } as const;

export type Dir = "up" | "down" | "left" | "right";
const D: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPP: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };
/** Order to break ties (so choices are stable). */
const ORDER: Dir[] = ["up", "left", "down", "right"];

export type CritterName = "fox" | "raccoon" | "badger" | "hedgehog";
export const CRITTERS: CritterName[] = ["fox", "raccoon", "badger", "hedgehog"];
const CORNER: Record<CritterName, { x: number; y: number }> = {
  fox: { x: 17, y: -2 },
  raccoon: { x: 1, y: -2 },
  badger: { x: 17, y: 22 },
  hedgehog: { x: 1, y: 22 },
};

export interface Mover {
  x: number;
  y: number;
  dir: Dir;
  /** Progress towards the next tile in `dir` (0..1). */
  p: number;
  moving: boolean;
}

export interface Critter extends Mover {
  name: CritterName;
  /** home: waiting in the den; leaving: heading out of the gate; hunt; eyes: going back to the den. */
  mode: "home" | "leaving" | "hunt" | "eyes";
  /** Seconds until it leaves the den. */
  wait: number;
  scared: boolean;
}

export type MazeEvent =
  | { type: "munch" }
  | { type: "lantern" }
  | { type: "catch"; name: CritterName; points: number; x: number; y: number }
  | { type: "peach"; points: number; x: number; y: number }
  | { type: "caught"; by: CritterName }
  | { type: "clear"; level: number }
  | { type: "over" };

export interface State {
  seed: number;
  /** ready: waiting for the first move; dying and clearing: short pauses. */
  phase: "ready" | "play" | "dying" | "clearing" | "over";
  level: number;
  score: number;
  lives: number;
  /** Tiles still holding a shoot or lantern ("." or "o"), by row. */
  food: string[];
  left: number;
  panda: Mover & { want: Dir | null };
  critters: Critter[];
  /** Seconds the critters stay scared, and how many were caught this time. */
  scared: number;
  chain: number;
  /** Seconds into the current level (for scatter/chase waves). */
  clock: number;
  /** A pause after something happens (dying, clearing). */
  pause: number;
  peach: { at: number; shown: number } | null;
  peachesShown: number;
  events: MazeEvent[];
  /** Animation clock, seconds. */
  time: number;
}

function rand(s: State): number {
  s.seed = (s.seed + 0x6d2b79f5) >>> 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const wrapX = (x: number) => ((x % COLS) + COLS) % COLS;
export const tileAt = (x: number, y: number): string => (y < 0 || y >= ROWS ? "#" : MAZE[y][wrapX(x)]);
/** Whether a tile can be walked on (the gate only by critters that are allowed). */
export function open(x: number, y: number, gate = false): boolean {
  const t = tileAt(x, y);
  if (t === "#") return false;
  if (t === "-" || t === "D") return gate;
  return true;
}

const countFood = (food: string[]) => food.reduce((n, row) => n + [...row].filter((c) => c === "." || c === "o").length, 0);

function freshFood(): string[] {
  return MAZE.map((row) => row.replace(/[^.o]/g, " "));
}

/** Speeds in tiles per second, growing with the level. */
export function speeds(level: number) {
  const k = Math.min(1, (level - 1) / 6);
  return {
    panda: 7.6 + k * 1.4,
    critter: 6.9 + k * 2.0,
    scared: 4.2,
    tunnel: 4,
    eyes: 15,
    scareTime: Math.max(1.6, 7 - (level - 1) * 0.9),
  };
}

function startPositions(s: State) {
  s.panda = { x: 9, y: 15, dir: "left", p: 0, moving: false, want: null };
  s.critters = CRITTERS.map((name, i) => ({
    name,
    x: i === 0 ? OUTSIDE.x : 8 + (i - 1),
    y: i === 0 ? OUTSIDE.y : DEN.y,
    dir: i === 0 ? "left" : "up",
    p: 0,
    moving: true,
    mode: i === 0 ? "hunt" : "home",
    wait: [0, 1.5, 5, 9][i] * Math.max(0.4, 1 - (s.level - 1) * 0.15),
    scared: false,
  }));
  s.scared = 0;
  s.chain = 0;
  s.clock = 0;
}

export function newGame(seed: number): State {
  const s = {
    seed: seed >>> 0,
    phase: "ready",
    level: 1,
    score: 0,
    lives: LIVES,
    food: freshFood(),
    left: 0,
    scared: 0,
    chain: 0,
    clock: 0,
    pause: 0,
    peach: null,
    peachesShown: 0,
    events: [],
    time: 0,
  } as unknown as State;
  s.left = countFood(s.food);
  startPositions(s);
  return s;
}

/** Ask the panda to turn (or start moving). The turn waits until it can be made. */
export function steer(s: State, dir: Dir) {
  s.panda.want = dir;
  if (s.phase === "ready") s.phase = "play";
}

/** Scatter (to their corners) or chase, by seconds into the level. */
export function chasing(clock: number): boolean {
  const waves = [7, 20, 7, 20, 5, 20, 5];
  let t = clock;
  for (let i = 0; i < waves.length; i++) {
    if (t < waves[i]) return i % 2 === 1;
    t -= waves[i];
  }
  return true;
}

function target(s: State, c: Critter): { x: number; y: number } {
  const pa = s.panda;
  if (c.mode === "eyes") return DEN;
  if (c.mode === "leaving") return OUTSIDE;
  if (!chasing(s.clock)) return CORNER[c.name];
  const [dx, dy] = D[pa.dir];
  switch (c.name) {
    case "fox":
      return pa;
    case "raccoon":
      return { x: pa.x + dx * 3, y: pa.y + dy * 3 };
    case "badger": {
      const fox = s.critters[0];
      return { x: pa.x * 2 - fox.x, y: pa.y * 2 - fox.y };
    }
    case "hedgehog":
      return (pa.x - c.x) ** 2 + (pa.y - c.y) ** 2 > 36 ? pa : CORNER.hedgehog;
  }
}

/** Choose a critter's way on at a tile centre. */
function chooseDir(s: State, c: Critter) {
  const gate = c.mode === "eyes" || c.mode === "leaving";
  const ways = ORDER.filter((d) => d !== OPP[c.dir] && open(c.x + D[d][0], c.y + D[d][1], gate));
  if (!ways.length) {
    c.dir = OPP[c.dir];
    return;
  }
  if (c.scared && c.mode === "hunt") {
    c.dir = ways[Math.floor(rand(s) * ways.length)];
    return;
  }
  const t = target(s, c);
  let best = ways[0];
  let bestD = Infinity;
  for (const d of ways) {
    const nx = c.x + D[d][0];
    const ny = c.y + D[d][1];
    const dist = (nx - t.x) ** 2 + (ny - t.y) ** 2;
    if (dist < bestD) {
      bestD = dist;
      best = d;
    }
  }
  c.dir = best;
}

function eat(s: State) {
  const { x, y } = s.panda;
  const row = s.food[y];
  const t = row?.[x];
  if (t !== "." && t !== "o") return;
  s.food[y] = row.slice(0, x) + " " + row.slice(x + 1);
  s.left--;
  if (t === ".") {
    s.score += POINTS.shoot;
    s.events.push({ type: "munch" });
  } else {
    s.score += POINTS.lantern;
    s.scared = speeds(s.level).scareTime;
    s.chain = 0;
    for (const c of s.critters) {
      if (c.mode === "hunt") {
        c.scared = true;
        // Scared critters turn round at once.
        c.dir = OPP[c.dir];
        c.p = 1 - c.p;
        c.x -= D[c.dir][0];
        c.y -= D[c.dir][1];
        c.x = wrapX(c.x);
      }
    }
    s.events.push({ type: "lantern" });
  }
  // A peach appears twice a level, under the den.
  const eaten = countFood(freshFood()) - s.left;
  if ((eaten === 60 || eaten === 140) && s.peachesShown < 2 && !s.peach) {
    s.peach = { at: 9.5, shown: 0 };
    s.peachesShown++;
  }
  if (s.left === 0) {
    s.phase = "clearing";
    s.pause = 2.2;
    s.events.push({ type: "clear", level: s.level });
  }
}

/** Move a mover along at `speed`; `onTile` runs at each tile centre reached. */
function advance(m: Mover, speed: number, dt: number, onTile: () => void) {
  if (!m.moving) {
    onTile();
    return;
  }
  m.p += speed * dt;
  while (m.p >= 1) {
    m.p -= 1;
    m.x = wrapX(m.x + D[m.dir][0]);
    m.y += D[m.dir][1];
    onTile();
    if (!m.moving) {
      m.p = 0;
      break;
    }
  }
}

/** Where a mover is drawn (tile units, can be fractional). */
export function posOf(m: Mover): { x: number; y: number } {
  return { x: m.x + D[m.dir][0] * m.p, y: m.y + D[m.dir][1] * m.p };
}

export function step(s: State, input: { dir: Dir | null } = { dir: null }): void {
  if (input.dir) steer(s, input.dir);
  s.time += STEP;
  if (s.phase === "ready" || s.phase === "over") return;
  if (s.phase === "dying" || s.phase === "clearing") {
    s.pause -= STEP;
    if (s.pause > 0) return;
    if (s.phase === "clearing") {
      s.level++;
      s.food = freshFood();
      s.left = countFood(s.food);
      s.peach = null;
      s.peachesShown = 0;
    } else if (s.lives <= 0) {
      s.phase = "over";
      s.events.push({ type: "over" });
      return;
    }
    startPositions(s);
    s.phase = "ready";
    return;
  }

  const dt = STEP;
  s.clock += dt;
  const sp = speeds(s.level);
  if (s.scared > 0) {
    s.scared -= dt;
    if (s.scared <= 0) for (const c of s.critters) c.scared = false;
  }
  if (s.peach) {
    s.peach.shown += dt;
    if (s.peach.shown > s.peach.at) s.peach = null;
  }

  // The panda: turn when the way is open, otherwise carry on, otherwise stop.
  const pa = s.panda;
  if (pa.want && pa.want === OPP[pa.dir] && pa.moving) {
    // Turning back can happen at once, mid-tile.
    pa.x = wrapX(pa.x + D[pa.dir][0]);
    pa.y += D[pa.dir][1];
    pa.dir = pa.want;
    pa.p = 1 - pa.p;
    pa.want = null;
  }
  advance(pa, sp.panda, dt, () => {
    eat(s);
    if (pa.want && open(pa.x + D[pa.want][0], pa.y + D[pa.want][1])) {
      pa.dir = pa.want;
      pa.want = null;
      pa.moving = true;
    } else pa.moving = open(pa.x + D[pa.dir][0], pa.y + D[pa.dir][1]);
  });
  if (s.phase !== "play") return;

  // The critters.
  for (const c of s.critters) {
    if (c.mode === "home") {
      c.wait -= dt;
      if (c.wait <= 0) {
        c.mode = "leaving";
        c.x = DEN.x;
        c.y = DEN.y;
        c.p = 0;
        c.dir = "up";
      }
      continue;
    }
    const inTunnel = c.y === 9 && (c.x <= 3 || c.x >= COLS - 4);
    const speed = c.mode === "eyes" ? sp.eyes : c.scared ? sp.scared : inTunnel ? sp.tunnel : sp.critter;
    advance(c, speed, dt, () => {
      if (c.mode === "leaving" && c.x === OUTSIDE.x && c.y === OUTSIDE.y) {
        c.mode = "hunt";
        c.dir = rand(s) < 0.5 ? "left" : "right";
      }
      if (c.mode === "eyes" && c.x === DEN.x && c.y === DEN.y) {
        c.mode = "leaving";
        c.scared = false;
      }
      chooseDir(s, c);
    });
  }

  // Meeting a critter.
  const pp = posOf(pa);
  for (const c of s.critters) {
    if (c.mode !== "hunt") continue;
    const cp = posOf(c);
    let dx = Math.abs(cp.x - pp.x);
    dx = Math.min(dx, COLS - dx);
    if (dx + Math.abs(cp.y - pp.y) > 0.75) continue;
    if (c.scared) {
      s.chain++;
      const points = POINTS.critter * 2 ** (s.chain - 1);
      s.score += points;
      c.mode = "eyes";
      c.scared = false;
      s.events.push({ type: "catch", name: c.name, points, x: cp.x, y: cp.y });
    } else {
      s.lives--;
      s.phase = "dying";
      s.pause = 2;
      s.events.push({ type: "caught", by: c.name });
      return;
    }
  }

  // The peach.
  if (s.peach && pa.x === PEACH.x && pa.y === PEACH.y && pa.p < 0.5) {
    const points = POINTS.peach * s.level;
    s.score += points;
    s.peach = null;
    s.events.push({ type: "peach", points, x: PEACH.x, y: PEACH.y });
  }
}

export const PEACH_TILE = PEACH;

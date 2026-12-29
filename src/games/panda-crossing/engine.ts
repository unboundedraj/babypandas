/**
 * Panda Crossing: hop a panda forward across meadows, roads, rivers and
 * railway lines for as long as you can. Cars squash, rivers need a log or a
 * lily pad underfoot, trains come after a warning light, and the view keeps
 * creeping forward: fall behind it and a hawk grabs you.
 *
 * Plain TypeScript, seeded, fixed 60 Hz steps (state changed in place).
 * Lanes are generated as the panda goes; moving things are placed from the
 * clock alone, so a lane never needs updating. Row 0 is the start; rows grow
 * forwards (up the screen). Field 440 wide (11 tiles of 40).
 */

export const T = 40;
export const COLS = 11;
export const W = COLS * T;
export const VIEW_ROWS = 16;
export const STEP = 1 / 60;
export const HOP_TIME = 0.11;
const MARGIN = 3 * T;

export type Dir = "up" | "down" | "left" | "right";
export type LaneKind = "grass" | "road" | "river" | "rail";
export type Death = "car" | "splash" | "train" | "hawk" | "swept";

export interface Mover {
  /** Start offset along the lane's loop, and length in px. */
  o: number;
  len: number;
  /** Look: vehicle kind for roads, "log"/"pad" for rivers. */
  look: number;
}

export interface Lane {
  kind: LaneKind;
  /** Grass: blocked columns (bamboo clumps, rocks) and a bamboo shoot to pick up. */
  blocks: number[];
  shoot: number | null;
  /** Roads and rivers: things moving one way at a speed (px/s), looping every `period` px. */
  dir: 1 | -1;
  speed: number;
  period: number;
  movers: Mover[];
  /** Rails: a train every `every` seconds, starting `phase` seconds in. */
  every: number;
  phase: number;
}

export type CrossEvent =
  | { type: "hop"; row: number }
  | { type: "shoot"; row: number; col: number }
  | { type: "best"; row: number }
  | { type: "warn"; row: number }
  | { type: "dead"; why: Death; x: number; row: number };

export interface State {
  seed: number;
  lanes: Lane[];
  /** The panda: column-free x (px, centre) and row; while hopping, from → to. */
  x: number;
  row: number;
  hop: { fromX: number; fromRow: number; t: number } | null;
  facing: Dir;
  queued: Dir | null;
  /** The bottom edge of the view, in rows (creeps forward). */
  cam: number;
  best: number;
  shoots: number;
  time: number;
  phase: "ready" | "play" | "over";
  death: Death | null;
  taken: Set<number>;
  events: CrossEvent[];
}

function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const grass = (blocks: number[], shoot: number | null): Lane => ({ kind: "grass", blocks, shoot, dir: 1, speed: 0, period: 1, movers: [], every: 0, phase: 0 });

/** Makes lanes up to `upTo` (inclusive). Difficulty grows with the row. */
function generate(s: State, upTo: number) {
  while (s.lanes.length <= upTo) {
    const r = rng(s.seed + s.lanes.length * 7919);
    const row = s.lanes.length;
    if (row < 4) {
      s.lanes.push(grass(row === 0 ? [] : [0, COLS - 1], null));
      continue;
    }
    const d = Math.min(1, row / 160);
    const prev = s.lanes[row - 1];
    const roll = r();
    let kind: LaneKind;
    if (prev.kind === "grass") kind = roll < 0.45 ? "road" : roll < 0.75 ? "river" : roll < 0.9 ? "rail" : "grass";
    else if (prev.kind === "road") kind = roll < 0.55 + d * 0.15 ? "road" : "grass";
    else if (prev.kind === "river") kind = roll < 0.5 + d * 0.1 ? "river" : "grass";
    else kind = roll < 0.25 ? "rail" : "grass";
    // Never more than four hard lanes in a row before a rest.
    let run = 0;
    for (let i = row - 1; i >= 0 && s.lanes[i].kind !== "grass"; i--) run++;
    if (run >= 4) kind = "grass";
    const dir: 1 | -1 = r() < 0.5 ? 1 : -1;
    if (kind === "grass") {
      const blocks: number[] = [];
      for (let c = 0; c < COLS; c++) if (r() < 0.12 + d * 0.08) blocks.push(c);
      // Keep at least a few open tiles.
      while (blocks.length > 5) blocks.splice(Math.floor(r() * blocks.length), 1);
      const free = [...Array(COLS).keys()].filter((c) => !blocks.includes(c));
      s.lanes.push(grass(blocks, r() < 0.3 ? free[Math.floor(r() * free.length)] : null));
    } else if (kind === "road") {
      const speed = (70 + r() * 70) * (1 + d * 0.9);
      const movers: Mover[] = [];
      let o = 0;
      const look = Math.floor(r() * 4);
      while (o < W + MARGIN) {
        const truck = r() < 0.2;
        const len = truck ? T * 2.6 : T * (1.3 + r() * 0.3);
        movers.push({ o, len, look: truck ? 4 : (look + movers.length) % 4 });
        o += len + T * (2.2 + r() * 3.2 - d * 0.8);
      }
      s.lanes.push({ kind, blocks: [], shoot: null, dir, speed, period: Math.max(o, W + MARGIN * 2), movers, every: 0, phase: 0 });
    } else if (kind === "river") {
      const speed = (35 + r() * 45) * (1 + d * 0.6);
      const pads = r() < 0.3;
      const movers: Mover[] = [];
      let o = 0;
      while (o < W + MARGIN) {
        const len = pads ? T * 0.9 : T * (2 + Math.floor(r() * 3));
        movers.push({ o, len, look: pads ? 1 : 0 });
        o += len + (pads ? T * (0.4 + r() * 0.9) : T * (1.2 + r() * 1.8 + d * 0.6));
      }
      s.lanes.push({ kind, blocks: [], shoot: null, dir, speed: pads ? speed * 0.55 : speed, period: Math.max(o, W + MARGIN * 2), movers, every: 0, phase: 0 });
    } else {
      s.lanes.push({ kind, blocks: [], shoot: null, dir, speed: 950, period: 1, movers: [], every: 5 + r() * 5, phase: 1 + r() * 4 });
    }
  }
}

/** Where each mover of a lane is now: left edge x and length. */
export function moversAt(lane: Lane, time: number): { x: number; len: number; look: number }[] {
  return lane.movers.map((m) => {
    const p = (((m.o + lane.dir * lane.speed * time) % lane.period) + lane.period) % lane.period;
    return { x: p - MARGIN, len: m.len, look: m.look };
  });
}

export const TRAIN_LEN = T * 12;
const WARN = 1.4;
/** A rail lane's train: its left x (or null) and whether the warning light is on. */
export function trainAt(lane: Lane, time: number): { x: number | null; warn: boolean } {
  const t = time - lane.phase;
  if (t < -WARN) return { x: null, warn: false };
  const cycle = ((t % lane.every) + lane.every) % lane.every;
  const until = lane.every - cycle;
  const pass = (W + TRAIN_LEN + MARGIN) / lane.speed;
  const warn = until < WARN || cycle < pass;
  if (t < 0 || cycle > pass) return { x: null, warn };
  const x = lane.dir > 0 ? -TRAIN_LEN - MARGIN / 2 + cycle * lane.speed : W + MARGIN / 2 - cycle * lane.speed;
  return { x, warn };
}

export function newGame(seed: number): State {
  const s: State = {
    seed: seed >>> 0,
    lanes: [],
    x: Math.floor(COLS / 2) * T + T / 2,
    row: 0,
    hop: null,
    facing: "up",
    queued: null,
    cam: -3,
    best: 0,
    shoots: 0,
    time: 0,
    phase: "ready",
    death: null,
    taken: new Set(),
    events: [],
  };
  generate(s, VIEW_ROWS + 10);
  return s;
}

export const colOf = (x: number) => Math.max(0, Math.min(COLS - 1, Math.floor(x / T)));

function die(s: State, why: Death) {
  if (s.phase === "over") return;
  s.phase = "over";
  s.death = why;
  s.events.push({ type: "dead", why, x: s.x, row: s.row });
}

/** Asks for a hop (queued if one is under way). */
export function press(s: State, dir: Dir) {
  if (s.phase === "over") return;
  if (s.phase === "ready") s.phase = "play";
  if (s.hop) s.queued = dir;
  else startHop(s, dir);
}

function startHop(s: State, dir: Dir) {
  s.facing = dir;
  const toRow = s.row + (dir === "up" ? 1 : dir === "down" ? -1 : 0);
  // Snap to the tile grid when hopping off a log, so hops line up.
  const col = colOf(s.x);
  const toCol = col + (dir === "left" ? -1 : dir === "right" ? 1 : 0);
  if (toCol < 0 || toCol >= COLS || toRow < 0 || toRow < Math.floor(s.cam)) return;
  generate(s, toRow + VIEW_ROWS + 4);
  const lane = s.lanes[toRow];
  if (lane.kind === "grass" && lane.blocks.includes(toCol)) return;
  s.hop = { fromX: s.x, fromRow: s.row, t: 0 };
  s.row = toRow;
  s.x = toCol * T + T / 2;
  s.events.push({ type: "hop", row: toRow });
  if (toRow > s.best) {
    s.best = toRow;
    s.events.push({ type: "best", row: toRow });
  }
}

/** Panda's half width for collisions. */
const PW = T * 0.3;

export function step(s: State) {
  if (s.phase !== "play") return;
  s.time += STEP;
  generate(s, s.row + VIEW_ROWS + 4);
  // The view creeps forward, faster the further you are.
  const creep = 0.22 + Math.min(0.5, s.best / 400);
  const follow = s.row - 4;
  s.cam = Math.max(s.cam + creep * STEP, s.cam + (follow - s.cam) * Math.min(1, STEP * 3));
  if (s.hop) {
    s.hop.t += STEP;
    if (s.hop.t >= HOP_TIME) {
      s.hop = null;
      const lane = s.lanes[s.row];
      if (lane.kind === "grass" && lane.shoot === colOf(s.x) && !s.taken.has(s.row)) {
        s.taken.add(s.row);
        s.shoots++;
        s.events.push({ type: "shoot", row: s.row, col: colOf(s.x) });
      }
      if (s.queued) {
        const q = s.queued;
        s.queued = null;
        startHop(s, q);
      }
    }
  }
  const lane = s.lanes[s.row];
  if (lane.kind === "road") {
    for (const m of moversAt(lane, s.time)) if (s.x + PW > m.x + 3 && s.x - PW < m.x + m.len - 3) return die(s, "car");
  } else if (lane.kind === "river" && !s.hop) {
    const on = moversAt(lane, s.time).find((m) => s.x > m.x + 2 && s.x < m.x + m.len - 2);
    if (!on) return die(s, "splash");
    s.x += lane.dir * lane.speed * STEP;
    if (s.x < -T * 0.2 || s.x > W + T * 0.2) return die(s, "swept");
  } else if (lane.kind === "rail") {
    const tr = trainAt(lane, s.time);
    if (tr.x !== null && s.x + PW > tr.x && s.x - PW < tr.x + TRAIN_LEN) return die(s, "train");
  }
  // Warning lights for rails near the panda (sound once as each starts).
  for (let r = Math.max(0, s.row - 1); r <= s.row + 3 && r < s.lanes.length; r++) {
    const l = s.lanes[r];
    if (l.kind !== "rail") continue;
    const before = trainAt(l, s.time - STEP).warn;
    if (!before && trainAt(l, s.time).warn) s.events.push({ type: "warn", row: r });
  }
  if (s.row < s.cam - 0.6) die(s, "hawk");
}

/** Score: the furthest row reached plus 5 per bamboo shoot. */
export const score = (s: State) => s.best + s.shoots * 5;

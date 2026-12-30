/**
 * Bamboo Defense: pests march along a path toward the pandas' bamboo grove.
 * Build towers on the grass beside the path: bamboo archers, firecracker
 * mortars, frost lanterns that slow, and thunder gongs that chain. Each kill
 * pays coins; each pest that reaches the grove costs lives. Survive fifteen
 * waves to save the grove; the lives left decide the stars.
 *
 * Plain TypeScript, fixed step, deterministic, no browser APIs. Mutable state, like
 * the other arcade engines. Units are tiles.
 */

export const COLS = 16;
export const ROWS = 10;
export const STEP = 1 / 60;
export const WAVES = 15;
export const START_COINS = 160;
export const START_LIVES = 20;

export type TowerKind = "archer" | "mortar" | "frost" | "gong";
export type PestKind = "beetle" | "rabbit" | "boar" | "crow" | "badger";

export interface TowerLevel {
  cost: number;
  range: number;
  /** Shots (or pulses) a second. */
  rate: number;
  damage: number;
  splash?: number;
  slow?: number;
  chain?: number;
}
export const TOWERS: Record<TowerKind, { name: string; levels: TowerLevel[]; ground?: boolean }> = {
  archer: {
    name: "Bamboo Archer",
    levels: [
      { cost: 50, range: 2.6, rate: 1.6, damage: 11 },
      { cost: 60, range: 2.8, rate: 2, damage: 18 },
      { cost: 100, range: 3.1, rate: 2.5, damage: 28 },
    ],
  },
  mortar: {
    name: "Firecracker Mortar",
    ground: true,
    levels: [
      { cost: 80, range: 3.2, rate: 0.55, damage: 30, splash: 1 },
      { cost: 90, range: 3.4, rate: 0.65, damage: 48, splash: 1.15 },
      { cost: 140, range: 3.7, rate: 0.75, damage: 75, splash: 1.3 },
    ],
  },
  frost: {
    name: "Frost Lantern",
    levels: [
      { cost: 70, range: 2.1, rate: 2, damage: 2, slow: 0.4 },
      { cost: 70, range: 2.4, rate: 2, damage: 4, slow: 0.5 },
      { cost: 110, range: 2.7, rate: 2, damage: 7, slow: 0.6 },
    ],
  },
  gong: {
    name: "Thunder Gong",
    levels: [
      { cost: 120, range: 2.4, rate: 0.8, damage: 24, chain: 3 },
      { cost: 120, range: 2.6, rate: 0.9, damage: 36, chain: 4 },
      { cost: 180, range: 2.9, rate: 1, damage: 55, chain: 5 },
    ],
  },
};

export const PESTS: Record<PestKind, { name: string; hp: number; speed: number; reward: number; flying?: boolean; lives: number; r: number }> = {
  beetle: { name: "Beetle", hp: 40, speed: 1.05, reward: 5, lives: 1, r: 0.22 },
  rabbit: { name: "Rabbit", hp: 30, speed: 1.9, reward: 6, lives: 1, r: 0.22 },
  boar: { name: "Boar", hp: 170, speed: 0.7, reward: 14, lives: 2, r: 0.32 },
  crow: { name: "Crow", hp: 55, speed: 1.35, reward: 8, flying: true, lives: 1, r: 0.24 },
  badger: { name: "Badger Boss", hp: 950, speed: 0.55, reward: 90, lives: 5, r: 0.42 },
};

export interface MapDef {
  name: string;
  /** Path corners (tile centres), from the entrance to the grove. */
  path: [number, number][];
  /** Tiles where nothing can be built (rocks, water), besides the path. */
  blocked: [number, number][];
}

export const MAPS: MapDef[] = [
  {
    name: "Meadow Bend",
    path: [
      [-1, 2],
      [5, 2],
      [5, 7],
      [11, 7],
      [11, 3],
      [16, 3],
    ],
    blocked: [
      [2, 6],
      [8, 1],
      [14, 7],
      [8, 4],
    ],
  },
  {
    name: "River Switchback",
    path: [
      [-1, 1],
      [13, 1],
      [13, 4],
      [2, 4],
      [2, 8],
      [16, 8],
    ],
    blocked: [
      [6, 2],
      [7, 2],
      [8, 2],
      [9, 6],
      [10, 6],
      [15, 5],
    ],
  },
  {
    name: "Mountain Spiral",
    path: [
      [-1, 8],
      [3, 8],
      [3, 1],
      [13, 1],
      [13, 6],
      [7, 6],
      [7, 4],
      [10, 4],
    ],
    blocked: [
      [0, 3],
      [15, 8],
      [10, 8],
      [5, 3],
    ],
  },
];

export interface Tower {
  id: number;
  kind: TowerKind;
  x: number;
  y: number;
  level: number;
  cool: number;
  spent: number;
  /** Angle the tower faces (for drawing). */
  aim: number;
}
export interface Pest {
  id: number;
  kind: PestKind;
  hp: number;
  max: number;
  /** Distance along the path, in tiles. */
  d: number;
  slow: number;
  slowT: number;
  x: number;
  y: number;
}
export interface Shot {
  id: number;
  kind: "arrow" | "shell";
  x: number;
  y: number;
  tx: number;
  ty: number;
  target: number;
  damage: number;
  splash: number;
  t: number;
  dur: number;
  sx: number;
  sy: number;
}

export type DefenseEvent =
  | { type: "build"; kind: TowerKind }
  | { type: "upgrade"; level: number }
  | { type: "sell"; coins: number }
  | { type: "shoot"; kind: TowerKind; x: number; y: number }
  | { type: "boom"; x: number; y: number; r: number }
  | { type: "zap"; points: [number, number][] }
  | { type: "frost"; x: number; y: number; r: number }
  | { type: "kill"; x: number; y: number; coins: number; kind: PestKind }
  | { type: "leak"; lives: number }
  | { type: "wave"; wave: number }
  | { type: "cleared"; wave: number; bonus: number }
  | { type: "won" }
  | { type: "lost" };

export interface State {
  map: number;
  coins: number;
  lives: number;
  /** Waves sent so far. */
  wave: number;
  phase: "build" | "wave" | "won" | "lost";
  towers: Tower[];
  pests: Pest[];
  shots: Shot[];
  /** Pests still to come this wave: [kind, at seconds]. */
  queue: [PestKind, number][];
  waveTime: number;
  time: number;
  seed: number;
  nextId: number;
  kills: number;
  events: DefenseEvent[];
}

// ---- The path ----

const pathCache = new Map<number, { cells: Set<string>; length: number; segs: { ax: number; ay: number; bx: number; by: number; len: number; at: number }[] }>();
export function pathOf(map: number) {
  let p = pathCache.get(map);
  if (p) return p;
  const pts = MAPS[map].path;
  const cells = new Set<string>();
  const segs: { ax: number; ay: number; bx: number; by: number; len: number; at: number }[] = [];
  let at = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const len = Math.abs(bx - ax) + Math.abs(by - ay);
    segs.push({ ax, ay, bx, by, len, at });
    at += len;
    for (let k = 0; k <= len; k++) {
      const x = ax + Math.sign(bx - ax) * k;
      const y = ay + Math.sign(by - ay) * k;
      if (x >= 0 && x < COLS && y >= 0 && y < ROWS) cells.add(`${x},${y}`);
    }
  }
  p = { cells, length: at, segs };
  pathCache.set(map, p);
  return p;
}

/** Point on the path at a distance (tile centres are at whole numbers + 0.5). */
export function pointAt(map: number, d: number): [number, number] {
  const { segs } = pathOf(map);
  for (const s of segs)
    if (d <= s.at + s.len) {
      const k = (d - s.at) / (s.len || 1);
      return [s.ax + (s.bx - s.ax) * k + 0.5, s.ay + (s.by - s.ay) * k + 0.5];
    }
  const last = segs[segs.length - 1];
  return [last.bx + 0.5, last.by + 0.5];
}

export function canBuild(s: State, x: number, y: number) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return false;
  if (pathOf(s.map).cells.has(`${x},${y}`)) return false;
  if (MAPS[s.map].blocked.some(([bx, by]) => bx === x && by === y)) return false;
  return !s.towers.some((t) => t.x === x && t.y === y);
}

// ---- Waves ----

/** The pests of a wave (1-based), spaced out in seconds. */
export function waveOf(n: number): [PestKind, number][] {
  const out: [PestKind, number][] = [];
  let t = 0;
  const add = (kind: PestKind, count: number, gap: number) => {
    for (let i = 0; i < count; i++) {
      out.push([kind, t]);
      t += gap;
    }
    t += 1.2;
  };
  add("beetle", 6 + n, Math.max(0.45, 1 - n * 0.03));
  if (n >= 2) add("rabbit", 2 + Math.floor(n * 0.8), 0.5);
  if (n >= 4) add("boar", 1 + Math.floor((n - 3) / 2), 1.6);
  if (n >= 6) add("crow", 3 + Math.floor((n - 5) * 0.7), 0.8);
  if (n === 10 || n === 15) add("badger", n === 15 ? 2 : 1, 4);
  return out;
}

export const hpScale = (wave: number) => Math.pow(1.22, wave - 1);

// ---- Game ----

export function newGame(map = 0, seed = 1): State {
  return { map, coins: START_COINS, lives: START_LIVES, wave: 0, phase: "build", towers: [], pests: [], shots: [], queue: [], waveTime: 0, time: 0, seed: seed >>> 0, nextId: 1, kills: 0, events: [] };
}

export function build(s: State, kind: TowerKind, x: number, y: number): boolean {
  if (s.phase === "won" || s.phase === "lost" || !canBuild(s, x, y)) return false;
  const cost = TOWERS[kind].levels[0].cost;
  if (s.coins < cost) return false;
  s.coins -= cost;
  s.towers.push({ id: s.nextId++, kind, x, y, level: 0, cool: 0, spent: cost, aim: -Math.PI / 2 });
  s.events.push({ type: "build", kind });
  return true;
}

export function upgradeCost(t: Tower) {
  return TOWERS[t.kind].levels[t.level + 1]?.cost ?? null;
}

export function upgrade(s: State, id: number): boolean {
  const t = s.towers.find((x) => x.id === id);
  if (!t || s.phase === "won" || s.phase === "lost") return false;
  const c = upgradeCost(t);
  if (c === null || s.coins < c) return false;
  s.coins -= c;
  t.level++;
  t.spent += c;
  s.events.push({ type: "upgrade", level: t.level });
  return true;
}

export const sellValue = (t: Tower) => Math.floor(t.spent * 0.7);

export function sell(s: State, id: number): boolean {
  const i = s.towers.findIndex((x) => x.id === id);
  if (i < 0 || s.phase === "won" || s.phase === "lost") return false;
  const coins = sellValue(s.towers[i]);
  s.coins += coins;
  s.towers.splice(i, 1);
  s.events.push({ type: "sell", coins });
  return true;
}

export function sendWave(s: State): boolean {
  if (s.phase !== "build" || s.wave >= WAVES) return false;
  s.wave++;
  s.queue = waveOf(s.wave);
  s.waveTime = 0;
  s.phase = "wave";
  s.events.push({ type: "wave", wave: s.wave });
  return true;
}

function spawn(s: State, kind: PestKind) {
  const P = PESTS[kind];
  const hp = Math.round(P.hp * hpScale(s.wave));
  const [x, y] = pointAt(s.map, 0);
  s.pests.push({ id: s.nextId++, kind, hp, max: hp, d: 0, slow: 0, slowT: 0, x, y });
}

function hurt(s: State, p: Pest, dmg: number) {
  if (p.hp <= 0) return;
  p.hp -= dmg;
  if (p.hp <= 0) {
    const coins = PESTS[p.kind].reward;
    s.coins += coins;
    s.kills++;
    s.events.push({ type: "kill", x: p.x, y: p.y, coins, kind: p.kind });
  }
}

const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

export function step(s: State) {
  if (s.phase !== "wave") return;
  s.time += STEP;
  s.waveTime += STEP;
  while (s.queue.length && s.queue[0][1] <= s.waveTime) spawn(s, s.queue.shift()![0]);
  const end = pathOf(s.map).length;

  // Pests walk; frost slows them for a moment.
  for (const p of s.pests) {
    if (p.hp <= 0) continue;
    if (p.slowT > 0) p.slowT -= STEP;
    else p.slow = 0;
    p.d += PESTS[p.kind].speed * (1 - p.slow) * STEP;
    [p.x, p.y] = pointAt(s.map, p.d);
    if (p.d >= end) {
      p.hp = 0;
      const lives = PESTS[p.kind].lives;
      s.lives = Math.max(0, s.lives - lives);
      s.events.push({ type: "leak", lives });
    }
  }

  // Towers.
  for (const t of s.towers) {
    const L = TOWERS[t.kind].levels[t.level];
    t.cool -= STEP;
    const cx = t.x + 0.5;
    const cy = t.y + 0.5;
    const inRange = s.pests.filter((p) => p.hp > 0 && dist(cx, cy, p.x, p.y) <= L.range && !(TOWERS[t.kind].ground && PESTS[p.kind].flying));
    if (!inRange.length || t.cool > 0) continue;
    t.cool = 1 / L.rate;
    if (t.kind === "frost") {
      for (const p of inRange) {
        p.slow = Math.max(p.slow, L.slow!);
        p.slowT = 0.8;
        hurt(s, p, L.damage);
      }
      s.events.push({ type: "frost", x: cx, y: cy, r: L.range });
      continue;
    }
    // The pest furthest along.
    const target = inRange.reduce((a, b) => (b.d > a.d ? b : a));
    t.aim = Math.atan2(target.y - cy, target.x - cx);
    s.events.push({ type: "shoot", kind: t.kind, x: cx, y: cy });
    if (t.kind === "gong") {
      const hit: Pest[] = [target];
      let last = target;
      while (hit.length < L.chain!) {
        const next = s.pests.filter((p) => p.hp > 0 && !hit.includes(p) && dist(last.x, last.y, p.x, p.y) < 1.6).sort((a, b) => dist(last.x, last.y, a.x, a.y) - dist(last.x, last.y, b.x, b.y))[0];
        if (!next) break;
        hit.push(next);
        last = next;
      }
      s.events.push({ type: "zap", points: [[cx, cy], ...hit.map((p): [number, number] => [p.x, p.y])] });
      hit.forEach((p, i) => hurt(s, p, L.damage * Math.pow(0.85, i)));
      continue;
    }
    if (t.kind === "archer") {
      s.shots.push({ id: s.nextId++, kind: "arrow", x: cx, y: cy, sx: cx, sy: cy, tx: target.x, ty: target.y, target: target.id, damage: L.damage, splash: 0, t: 0, dur: dist(cx, cy, target.x, target.y) / 9 });
    } else {
      // Lead the target a little for the shell's flight.
      const dur = 0.7;
      const [lx, ly] = pointAt(s.map, target.d + PESTS[target.kind].speed * (1 - target.slow) * dur);
      s.shots.push({ id: s.nextId++, kind: "shell", x: cx, y: cy, sx: cx, sy: cy, tx: lx, ty: ly, target: -1, damage: L.damage, splash: L.splash!, t: 0, dur });
    }
  }

  // Shots fly.
  for (const sh of s.shots) {
    sh.t += STEP;
    if (sh.kind === "arrow") {
      const p = s.pests.find((q) => q.id === sh.target && q.hp > 0);
      if (p) {
        sh.tx = p.x;
        sh.ty = p.y;
      }
      const k = Math.min(1, sh.t / Math.max(0.05, sh.dur));
      sh.x = sh.sx + (sh.tx - sh.sx) * k;
      sh.y = sh.sy + (sh.ty - sh.sy) * k;
      if (k >= 1) {
        if (p) hurt(s, p, sh.damage);
        sh.t = -1;
      }
    } else {
      const k = Math.min(1, sh.t / sh.dur);
      sh.x = sh.sx + (sh.tx - sh.sx) * k;
      sh.y = sh.sy + (sh.ty - sh.sy) * k;
      if (k >= 1) {
        for (const p of s.pests) if (p.hp > 0 && !PESTS[p.kind].flying && dist(p.x, p.y, sh.tx, sh.ty) <= sh.splash) hurt(s, p, sh.damage);
        s.events.push({ type: "boom", x: sh.tx, y: sh.ty, r: sh.splash });
        sh.t = -1;
      }
    }
  }
  s.shots = s.shots.filter((x) => x.t >= 0);
  s.pests = s.pests.filter((p) => p.hp > 0);

  if (s.lives <= 0) {
    s.phase = "lost";
    s.events.push({ type: "lost" });
    return;
  }
  if (!s.queue.length && !s.pests.length) {
    s.shots = [];
    if (s.wave >= WAVES) {
      s.phase = "won";
      s.events.push({ type: "won" });
      return;
    }
    const bonus = 15 + s.wave * 3;
    s.coins += bonus;
    s.phase = "build";
    s.events.push({ type: "cleared", wave: s.wave, bonus });
  }
}

export const starsFor = (lives: number) => (lives >= 18 ? 3 : lives >= 10 ? 2 : lives > 0 ? 1 : 0);

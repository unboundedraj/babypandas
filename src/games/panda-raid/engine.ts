/**
 * Panda Raid: raid an enemy fort. Deploy panda troops around the edge; they
 * pick targets and fight on their own. Defences shoot back. Earn a star for
 * 50% destruction, one for flattening the town hall, and one for 100%.
 *
 * Plain TypeScript, seeded, fixed 30 Hz steps (state changed in place).
 * The field is a 20 × 20 grid of tiles; positions are in tiles. Troops path
 * with a cost map in which walls are passable but expensive, so they go
 * round walls when the way round is short and break through when it isn't.
 */

export const N = 20;
export const STEP = 1 / 30;
export const BATTLE_TIME = 150;

export type BuildingKind = "hall" | "cannon" | "tower" | "mortar" | "storage" | "hut" | "wall";
export type TroopKind = "warrior" | "archer" | "giant" | "firecracker";

export const BUILDINGS: Record<BuildingKind, { size: number; hp: number; range?: number; minRange?: number; damage?: number; reload?: number; splash?: number }> = {
  hall: { size: 3, hp: 1800 },
  cannon: { size: 2, hp: 460, range: 6.5, damage: 26, reload: 1 },
  tower: { size: 2, hp: 400, range: 8, damage: 15, reload: 0.7 },
  mortar: { size: 2, hp: 440, range: 10, minRange: 3, damage: 45, reload: 4, splash: 1.4 },
  storage: { size: 2, hp: 620 },
  hut: { size: 1, hp: 260 },
  wall: { size: 1, hp: 320 },
};

export const TROOPS: Record<TroopKind, { name: string; hp: number; speed: number; damage: number; reload: number; range: number; prefers: "any" | "defense" | "wall" }> = {
  warrior: { name: "Warrior", hp: 130, speed: 1.6, damage: 18, reload: 0.9, range: 0.75, prefers: "any" },
  archer: { name: "Archer", hp: 55, speed: 1.7, damage: 11, reload: 0.85, range: 3.3, prefers: "any" },
  giant: { name: "Big Panda", hp: 620, speed: 1.05, damage: 34, reload: 1.8, range: 0.9, prefers: "defense" },
  firecracker: { name: "Firecracker", hp: 45, speed: 2.3, damage: 380, reload: 1, range: 0.8, prefers: "wall" },
};
export const TROOP_ORDER: TroopKind[] = ["warrior", "archer", "giant", "firecracker"];

const DEFENSES: BuildingKind[] = ["cannon", "tower", "mortar"];
export const isDefense = (k: BuildingKind) => DEFENSES.includes(k);

export interface Building {
  id: number;
  kind: BuildingKind;
  x: number;
  y: number;
  hp: number;
  max: number;
  cool: number;
  /** Facing of a cannon's barrel (radians). */
  aim: number;
}
export interface Troop {
  id: number;
  kind: TroopKind;
  x: number;
  y: number;
  hp: number;
  max: number;
  cool: number;
  target: number | null;
  path: [number, number][];
  /** Wall being broken on the way. */
  breaking: number | null;
  /** Seconds before trying to find a path again (when there was none). */
  wait: number;
}
export interface Shot {
  id: number;
  from: BuildingKind | TroopKind;
  x: number;
  y: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  damage: number;
  /** Troop it hits (single target), or a splash centre. */
  troop: number | null;
  building: number | null;
  splash: number;
}

export type RaidEvent =
  | { type: "deploy"; kind: TroopKind; x: number; y: number }
  | { type: "shoot"; from: BuildingKind | TroopKind; x: number; y: number }
  | { type: "hit"; x: number; y: number; big: boolean }
  | { type: "destroyed"; kind: BuildingKind; x: number; y: number }
  | { type: "fallen"; kind: TroopKind; x: number; y: number }
  | { type: "star"; stars: number }
  | { type: "end"; stars: number; percent: number };

export interface State {
  level: number;
  buildings: Building[];
  troops: Troop[];
  shots: Shot[];
  army: Record<TroopKind, number>;
  time: number;
  phase: "ready" | "battle" | "over";
  stars: number;
  percent: number;
  hallDown: boolean;
  nextId: number;
  seed: number;
  events: RaidEvent[];
  /** Total hit points of everything but walls (for the percentage). */
  totalHp: number;
}

/* ------------------------------------------------------------ levels */

export const LEVEL_COUNT = 12;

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

/** The army you get for a level. */
export function armyFor(level: number): Record<TroopKind, number> {
  return {
    warrior: 8 + level * 2,
    archer: 6 + level * 2,
    giant: level >= 2 ? 1 + Math.floor(level / 3) : 0,
    firecracker: level >= 3 ? 2 + Math.floor(level / 4) : 0,
  };
}

/** Builds fort `level` (1-based): a town hall, defences, storages, huts and (from level 2) walls. */
export function buildFort(level: number): Omit<Building, "id">[] {
  const r = rng(level * 7919 + 13);
  const out: Omit<Building, "id">[] = [];
  const taken = new Set<string>();
  const free = (x: number, y: number, size: number) => {
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) if (taken.has(`${x + dx},${y + dy}`) || x + dx < 3 || y + dy < 3 || x + dx > N - 4 || y + dy > N - 4) return false;
    return true;
  };
  const put = (kind: BuildingKind, x: number, y: number) => {
    const size = BUILDINGS[kind].size;
    if (!free(x, y, size)) return false;
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) taken.add(`${x + dx},${y + dy}`);
    const hp = Math.round(BUILDINGS[kind].hp * (1 + (level - 1) * 0.06));
    out.push({ kind, x, y, hp, max: hp, cool: r(), aim: r() * 6.28 });
    return true;
  };
  const c = Math.floor(N / 2) - 1;
  put("hall", c, c);
  // Walls round the core (from level 2), with gaps on the early forts.
  const ring = (rad: number, gaps: number) => {
    const cells: [number, number][] = [];
    for (let x = c - rad; x <= c + 2 + rad; x++) cells.push([x, c - rad], [x, c + 2 + rad]);
    for (let y = c - rad + 1; y <= c + 1 + rad; y++) cells.push([c - rad, y], [c + 2 + rad, y]);
    const skip = new Set<number>();
    for (let g = 0; g < gaps; g++) skip.add(Math.floor(r() * cells.length));
    cells.forEach(([x, y], i) => !skip.has(i) && put("wall", x, y));
  };
  // Defences: more and stronger with the level.
  const defenses: BuildingKind[] = ["cannon", "tower"];
  if (level >= 2) defenses.push("cannon");
  if (level >= 3) defenses.push("tower");
  if (level >= 4) defenses.push("mortar");
  if (level >= 6) defenses.push("cannon", "tower");
  if (level >= 8) defenses.push("mortar");
  if (level >= 10) defenses.push("tower", "cannon");
  if (level >= 12) defenses.push("mortar", "tower");
  const inner = Math.min(3, 2 + Math.floor(level / 5));
  let k = 0;
  for (const d of defenses) {
    const rad = k < 4 ? inner : inner + 3;
    for (let tries = 0; tries < 60; tries++) {
      const a = (k / Math.max(4, defenses.length)) * Math.PI * 2 + r() * 0.9;
      const x = Math.round(c + 0.5 + Math.cos(a) * rad + (r() - 0.5) * 2);
      const y = Math.round(c + 0.5 + Math.sin(a) * rad + (r() - 0.5) * 2);
      if (put(d, x, y)) break;
    }
    k++;
  }
  if (level >= 7) ring(1, Math.max(0, 12 - level));
  if (level >= 2) ring(inner + 2, Math.max(0, 6 - level));
  const extras = 3 + Math.floor(level / 2);
  for (let i = 0; i < extras; i++) {
    const kind: BuildingKind = i % 2 === 0 ? "storage" : "hut";
    for (let tries = 0; tries < 80; tries++) {
      const a = r() * Math.PI * 2;
      const rad = inner + 1 + r() * 4.5;
      if (put(kind, Math.round(c + Math.cos(a) * rad), Math.round(c + Math.sin(a) * rad))) break;
    }
  }
  return out;
}

export function newBattle(level: number, seed = 1): State {
  const buildings = buildFort(level).map((b, i) => ({ ...b, id: i + 1 }));
  return {
    level,
    buildings,
    troops: [],
    shots: [],
    army: armyFor(level),
    time: 0,
    phase: "ready",
    stars: 0,
    percent: 0,
    hallDown: false,
    nextId: buildings.length + 1,
    seed,
    events: [],
    totalHp: buildings.filter((b) => b.kind !== "wall").reduce((n, b) => n + b.max, 0),
  };
}

/* ------------------------------------------------------------ geometry */

const centre = (b: Building) => {
  const s = BUILDINGS[b.kind].size;
  return { x: b.x + s / 2, y: b.y + s / 2 };
};
/** Distance from a point to a building's footprint edge. */
export function distTo(b: Building, x: number, y: number) {
  const s = BUILDINGS[b.kind].size;
  const dx = Math.max(b.x - x, 0, x - (b.x + s));
  const dy = Math.max(b.y - y, 0, y - (b.y + s));
  return Math.hypot(dx, dy);
}
const alive = (s: State) => s.buildings.filter((b) => b.hp > 0);

/** Where troops may be dropped: on the field, not within one tile of a standing building. */
export function canDeploy(s: State, x: number, y: number): boolean {
  if (x < 0.3 || y < 0.3 || x > N - 0.3 || y > N - 0.3) return false;
  return !alive(s).some((b) => distTo(b, x, y) < 1.2);
}

export function deploy(s: State, kind: TroopKind, x: number, y: number): boolean {
  if (s.phase === "over" || s.army[kind] <= 0 || !canDeploy(s, x, y)) return false;
  s.army[kind]--;
  const t = TROOPS[kind];
  s.troops.push({ id: s.nextId++, kind, x, y, hp: t.hp, max: t.hp, cool: 0.2, target: null, path: [], breaking: null, wait: 0 });
  s.events.push({ type: "deploy", kind, x, y });
  if (s.phase === "ready") s.phase = "battle";
  return true;
}

/* ------------------------------------------------------------ pathing */

/** Cost-map path from a tile towards any tile next to the target (walls cost a lot but can be crossed). */
function pathTo(s: State, from: { x: number; y: number }, target: Building, reach: number): [number, number][] {
  const grid = new Int32Array(N * N); // 0 free, -1 building (blocked), >0 wall id
  for (const b of alive(s)) {
    const size = BUILDINGS[b.kind].size;
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) grid[(b.y + dy) * N + b.x + dx] = b.kind === "wall" ? b.id : -1;
  }
  const start = Math.min(N - 1, Math.max(0, Math.floor(from.y))) * N + Math.min(N - 1, Math.max(0, Math.floor(from.x)));
  const dist = new Float32Array(N * N).fill(Infinity);
  const prev = new Int32Array(N * N).fill(-1);
  dist[start] = 0;
  const open: number[] = [start];
  const goal = (i: number) => distTo(target, (i % N) + 0.5, Math.floor(i / N) + 0.5) <= Math.max(0.55, reach - 0.15);
  let found = -1;
  while (open.length) {
    // Small grids: a linear scan for the cheapest open tile is fine.
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (dist[open[i]] < dist[open[bi]]) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (goal(cur)) {
      found = cur;
      break;
    }
    const cx = cur % N;
    const cy = Math.floor(cur / N);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const ni = ny * N + nx;
      const cell = grid[ni];
      if (cell < 0) continue;
      // No cutting corners past buildings or walls.
      if (dx && dy && (grid[cy * N + nx] !== 0 || grid[ny * N + cx] !== 0)) continue;
      const cost = (dx && dy ? 1.41 : 1) + (cell > 0 ? 9 : 0);
      if (dist[cur] + cost < dist[ni]) {
        if (dist[ni] === Infinity) open.push(ni);
        dist[ni] = dist[cur] + cost;
        prev[ni] = cur;
      }
    }
  }
  if (found < 0) return [];
  const out: [number, number][] = [];
  for (let i = found; i !== start && i >= 0; i = prev[i]) out.unshift([i % N, Math.floor(i / N)]);
  return out;
}

function pickTarget(s: State, t: Troop): Building | null {
  const pref = TROOPS[t.kind].prefers;
  const standing = alive(s);
  let pool = standing.filter((b) => b.kind !== "wall");
  if (pref === "defense") {
    const d = pool.filter((b) => isDefense(b.kind));
    if (d.length) pool = d;
  }
  if (pref === "wall") {
    const w = standing.filter((b) => b.kind === "wall");
    if (w.length) pool = w;
  }
  let best: Building | null = null;
  let bd = Infinity;
  for (const b of pool) {
    const d = distTo(b, t.x, t.y);
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  return best;
}

/* ------------------------------------------------------------ the battle */

function damageBuilding(s: State, b: Building, dmg: number) {
  if (b.hp <= 0) return;
  b.hp -= dmg;
  if (b.hp <= 0) {
    b.hp = 0;
    const c = centre(b);
    s.events.push({ type: "destroyed", kind: b.kind, x: c.x, y: c.y });
    if (b.kind === "hall") s.hallDown = true;
    score(s);
  }
}

function score(s: State) {
  const left = s.buildings.filter((b) => b.kind !== "wall").reduce((n, b) => n + Math.max(0, b.hp), 0);
  s.percent = Math.floor((1 - left / s.totalHp) * 100);
  const stars = (s.percent >= 50 ? 1 : 0) + (s.hallDown ? 1 : 0) + (s.percent >= 100 ? 1 : 0);
  if (stars > s.stars) {
    s.stars = stars;
    s.events.push({ type: "star", stars });
  }
}

function end(s: State) {
  if (s.phase === "over") return;
  s.phase = "over";
  s.events.push({ type: "end", stars: s.stars, percent: s.percent });
}

const troopsLeft = (s: State) => Object.values(s.army).reduce((a, b) => a + b, 0);

export function step(s: State) {
  if (s.phase !== "battle") return;
  s.time += STEP;
  // Troops.
  for (const t of s.troops) {
    if (t.hp <= 0) continue;
    const spec = TROOPS[t.kind];
    t.cool = Math.max(0, t.cool - STEP);
    let target = t.target !== null ? s.buildings.find((b) => b.id === t.target && b.hp > 0) ?? null : null;
    if (!target) {
      target = pickTarget(s, t);
      t.target = target?.id ?? null;
      t.path = target ? pathTo(s, t, target, spec.range) : [];
      t.breaking = null;
    }
    if (!target) continue;
    // A wall in the way gets broken first.
    const wall = t.breaking !== null ? s.buildings.find((b) => b.id === t.breaking && b.hp > 0) ?? null : null;
    if (t.breaking !== null && !wall) {
      t.breaking = null;
      t.path = pathTo(s, t, target, spec.range);
    }
    const hitting = wall ?? (distTo(target, t.x, t.y) <= spec.range ? target : null);
    if (hitting) {
      if (t.cool <= 0) {
        t.cool = spec.reload;
        const c = centre(hitting);
        if (t.kind === "archer") {
          s.shots.push({ id: s.nextId++, from: "archer", x: t.x, y: t.y, tx: c.x, ty: c.y, t: 0, dur: 0.35, damage: spec.damage, troop: null, building: hitting.id, splash: 0 });
        } else if (t.kind === "firecracker") {
          // Blows up: big damage to walls around, less to anything else.
          for (const b of alive(s)) if (distTo(b, t.x, t.y) < 1.5) damageBuilding(s, b, b.kind === "wall" ? spec.damage : spec.damage / 6);
          s.events.push({ type: "hit", x: t.x, y: t.y, big: true });
          t.hp = 0;
          t.max = 0;
        } else {
          damageBuilding(s, hitting, spec.damage);
          s.events.push({ type: "hit", x: (t.x + c.x) / 2, y: (t.y + c.y) / 2, big: t.kind === "giant" });
        }
      }
      continue;
    }
    // Walk the path.
    t.wait = Math.max(0, t.wait - STEP);
    if (!t.path.length && t.wait <= 0) {
      t.path = pathTo(s, t, target, spec.range);
      if (!t.path.length) t.wait = 1;
    }
    const next = t.path[0];
    if (!next) continue;
    const wallHere = s.buildings.find((b) => b.kind === "wall" && b.hp > 0 && b.x === next[0] && b.y === next[1]);
    if (wallHere) {
      t.breaking = wallHere.id;
      continue;
    }
    const tx = next[0] + 0.5;
    const ty = next[1] + 0.5;
    const d = Math.hypot(tx - t.x, ty - t.y);
    const stepLen = spec.speed * STEP;
    if (d <= stepLen) {
      t.x = tx;
      t.y = ty;
      t.path.shift();
    } else {
      t.x += ((tx - t.x) / d) * stepLen;
      t.y += ((ty - t.y) / d) * stepLen;
    }
  }
  // Defences.
  for (const b of s.buildings) {
    const spec = BUILDINGS[b.kind];
    if (b.hp <= 0 || !spec.range) continue;
    b.cool = Math.max(0, b.cool - STEP);
    const c = centre(b);
    let best: Troop | null = null;
    let bd = Infinity;
    for (const t of s.troops) {
      if (t.hp <= 0) continue;
      const d = Math.hypot(t.x - c.x, t.y - c.y);
      if (d <= spec.range && d >= (spec.minRange ?? 0) && d < bd) {
        bd = d;
        best = t;
      }
    }
    if (!best) continue;
    b.aim = Math.atan2(best.y - c.y, best.x - c.x);
    if (b.cool > 0) continue;
    b.cool = spec.reload!;
    const dur = b.kind === "mortar" ? 1.1 : b.kind === "cannon" ? 0.25 : 0.3;
    s.shots.push({ id: s.nextId++, from: b.kind, x: c.x, y: c.y, tx: best.x, ty: best.y, t: 0, dur, damage: spec.damage!, troop: b.kind === "mortar" ? null : best.id, building: null, splash: spec.splash ?? 0 });
    s.events.push({ type: "shoot", from: b.kind, x: c.x, y: c.y });
  }
  // Shots land.
  for (const sh of s.shots) {
    sh.t += STEP;
    if (sh.t < sh.dur) continue;
    if (sh.building !== null) {
      const b = s.buildings.find((x) => x.id === sh.building);
      if (b) damageBuilding(s, b, sh.damage);
    } else if (sh.splash > 0) {
      for (const t of s.troops) if (t.hp > 0 && Math.hypot(t.x - sh.tx, t.y - sh.ty) < sh.splash) t.hp -= sh.damage;
      s.events.push({ type: "hit", x: sh.tx, y: sh.ty, big: true });
    } else if (sh.troop !== null) {
      const t = s.troops.find((x) => x.id === sh.troop);
      if (t && t.hp > 0) t.hp -= sh.damage;
    }
  }
  s.shots = s.shots.filter((sh) => sh.t < sh.dur);
  for (const t of s.troops)
    if (t.hp <= 0 && t.max > 0) {
      s.events.push({ type: "fallen", kind: t.kind, x: t.x, y: t.y });
      t.max = 0;
    }
  s.troops = s.troops.filter((t) => t.hp > 0);
  // The end: all flattened, out of time, or nothing left to fight with.
  if (s.percent >= 100 || s.time >= BATTLE_TIME || (s.troops.length === 0 && troopsLeft(s) === 0)) end(s);
}

/** Gives up the rest of the battle (keeps the stars earned so far). */
export function surrender(s: State) {
  if (s.phase === "battle") end(s);
}

/**
 * Bamboo Merge: slide every tile on a 4 × 4 tray; two tiles of the same
 * stage that meet merge into the next stage, from a seed to a giant panda
 * and beyond. Plain TypeScript, immutable moves. Tiles keep ids so the board
 * can animate slides and merges. Seeded, so a game replays the same.
 */

export const SIZE = 4;
export type Dir = "up" | "down" | "left" | "right";
/** Stage names; a tile's `level` indexes this (1 = seed). Level 11 is the giant panda (the goal). */
export const STAGES = ["", "Seed", "Sprout", "Shoot", "Stalk", "Leaf", "Cane", "Grove", "Bao", "Red Panda", "Baby Panda", "Giant Panda", "Golden Panda", "Moon Panda", "Star Panda", "Panda King", "Panda Legend"];
export const GOAL = 11;

export interface Tile {
  id: number;
  level: number;
  r: number;
  c: number;
  /** Set on the tile made by a merge this move (for the pop). */
  merged?: boolean;
  /** Set on a tile added this move (for the appear). */
  fresh?: boolean;
}

export interface Game {
  tiles: Tile[];
  score: number;
  /** Highest level reached. */
  top: number;
  moves: number;
  seed: number;
  nextId: number;
  over: boolean;
  /** Reached the goal (the game may go on). */
  won: boolean;
}

function rand(seed: number): [number, number] {
  const next = (seed + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

/** Points for making a tile of this level (doubles each stage, like 2, 4, 8 …). */
export const pointsFor = (level: number) => 2 ** level;

function spawn(g: Game): Game {
  const taken = new Set(g.tiles.map((t) => t.r * SIZE + t.c));
  const free = [...Array(SIZE * SIZE).keys()].filter((i) => !taken.has(i));
  if (!free.length) return g;
  let seed = g.seed;
  let x: number;
  [x, seed] = rand(seed);
  const at = free[Math.floor(x * free.length)];
  [x, seed] = rand(seed);
  const level = x < 0.9 ? 1 : 2;
  return { ...g, seed, nextId: g.nextId + 1, tiles: [...g.tiles, { id: g.nextId, level, r: Math.floor(at / SIZE), c: at % SIZE, fresh: true }] };
}

export function newGame(seed: number): Game {
  let g: Game = { tiles: [], score: 0, top: 1, moves: 0, seed: seed >>> 0, nextId: 1, over: false, won: false };
  g = spawn(spawn(g));
  return { ...g, top: Math.max(...g.tiles.map((t) => t.level)) };
}

const cellOf = (tiles: Tile[]) => {
  const grid: (Tile | null)[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  for (const t of tiles) grid[t.r][t.c] = t;
  return grid;
};

export function canMove(tiles: Tile[]): boolean {
  if (tiles.length < SIZE * SIZE) return true;
  const grid = cellOf(tiles);
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      const l = grid[r][c]!.level;
      if ((c + 1 < SIZE && grid[r][c + 1]!.level === l) || (r + 1 < SIZE && grid[r + 1][c]!.level === l)) return true;
    }
  return false;
}

export interface MoveResult {
  game: Game;
  moved: boolean;
  gained: number;
  /** Tiles absorbed by a merge, with where they slid to (shown for one animation, then dropped). */
  gone: Tile[];
}

/** Slides everything one way; merges pairs once each; adds a new seed when anything moved. */
export function move(g: Game, dir: Dir): MoveResult {
  if (g.over) return { game: g, moved: false, gained: 0, gone: [] };
  const grid = cellOf(g.tiles);
  const lines: { r: number; c: number }[][] = [];
  for (let i = 0; i < SIZE; i++) {
    const line: { r: number; c: number }[] = [];
    for (let j = 0; j < SIZE; j++) {
      // Walk each line from the side the tiles move towards.
      if (dir === "left") line.push({ r: i, c: j });
      if (dir === "right") line.push({ r: i, c: SIZE - 1 - j });
      if (dir === "up") line.push({ r: j, c: i });
      if (dir === "down") line.push({ r: SIZE - 1 - j, c: i });
    }
    lines.push(line);
  }
  const out: Tile[] = [];
  const gone: Tile[] = [];
  let gained = 0;
  let moved = false;
  let nextId = g.nextId;
  let top = g.top;
  for (const line of lines) {
    const items = line.map((p) => grid[p.r][p.c]).filter((t): t is Tile => !!t);
    let slot = 0;
    for (let k = 0; k < items.length; k++) {
      const t = items[k];
      const n = items[k + 1];
      const to = line[slot];
      if (n && n.level === t.level) {
        const level = t.level + 1;
        out.push({ id: nextId++, level, r: to.r, c: to.c, merged: true });
        gone.push({ ...t, r: to.r, c: to.c, merged: false, fresh: false }, { ...n, r: to.r, c: to.c, merged: false, fresh: false });
        gained += pointsFor(level);
        top = Math.max(top, level);
        moved = true;
        k++;
      } else {
        if (t.r !== to.r || t.c !== to.c) moved = true;
        out.push({ ...t, r: to.r, c: to.c, merged: false, fresh: false });
      }
      slot++;
    }
  }
  if (!moved) return { game: g, moved: false, gained: 0, gone: [] };
  let next: Game = { ...g, tiles: out, score: g.score + gained, moves: g.moves + 1, nextId, top, won: g.won || top >= GOAL };
  next = spawn(next);
  next = { ...next, over: !canMove(next.tiles) };
  return { game: next, moved: true, gained, gone };
}

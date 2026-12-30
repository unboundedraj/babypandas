/**
 * Panda Push: a box-pushing puzzle. The panda walks the garden and pushes
 * bamboo baskets (one at a time, never pulls) onto the lotus mats. When every
 * mat has a basket the level is done. Fewer moves earn more stars.
 *
 * Levels are written in the usual text form: `#` wall, space floor, `.` mat,
 * `$` basket, `*` basket on a mat, `@` panda, `+` panda on a mat. All levels
 * here are our own. Plain TypeScript, immutable states.
 */
import { LEVELS } from "./levels";

export { LEVELS };
export type Dir = "up" | "down" | "left" | "right";
export const DIRS: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export interface Level {
  w: number;
  h: number;
  walls: boolean[];
  /** Cells inside the walls (drawn as garden), the rest is outside. */
  inside: boolean[];
  goals: number[];
  boxes: number[];
  player: number;
  /** Moves for three stars (found by the solver when the levels were made). */
  par: number;
}

export interface Game {
  level: number;
  boxes: number[];
  player: number;
  facing: Dir;
  moves: number;
  pushes: number;
}

export function parse(rows: string[], par = 0): Level {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const walls = new Array(w * h).fill(false);
  const goals: number[] = [];
  const boxes: number[] = [];
  let player = -1;
  rows.forEach((row, y) => {
    for (let x = 0; x < w; x++) {
      const ch = row[x] ?? " ";
      const i = y * w + x;
      if (ch === "#") walls[i] = true;
      if (ch === "." || ch === "*" || ch === "+") goals.push(i);
      if (ch === "$" || ch === "*") boxes.push(i);
      if (ch === "@" || ch === "+") player = i;
    }
  });
  // Flood from the panda to find the garden inside the walls.
  const inside = new Array(w * h).fill(false);
  const stack = [player];
  while (stack.length) {
    const i = stack.pop()!;
    if (i < 0 || i >= w * h || inside[i] || walls[i]) continue;
    inside[i] = true;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    stack.push(i - w, i + w);
  }
  return { w, h, walls, inside, goals, boxes: boxes.sort((a, b) => a - b), player, par };
}

const cache = new Map<number, Level>();
export function levelAt(n: number): Level {
  let l = cache.get(n);
  if (!l) {
    const def = LEVELS[n - 1];
    l = parse(def.rows, def.par);
    cache.set(n, l);
  }
  return l;
}

export function newGame(level: number): Game {
  const l = levelAt(level);
  return { level, boxes: l.boxes.slice(), player: l.player, facing: "down", moves: 0, pushes: 0 };
}

/** One step; returns the same game when the panda can't move that way. */
export function step(g: Game, dir: Dir): { game: Game; pushed: number | null } {
  const l = levelAt(g.level);
  const [dx, dy] = DIRS[dir];
  const x = g.player % l.w;
  const y = Math.floor(g.player / l.w);
  const nx = x + dx;
  const ny = y + dy;
  if (nx < 0 || ny < 0 || nx >= l.w || ny >= l.h) return { game: g.facing === dir ? g : { ...g, facing: dir }, pushed: null };
  const to = ny * l.w + nx;
  if (l.walls[to]) return { game: g.facing === dir ? g : { ...g, facing: dir }, pushed: null };
  const bi = g.boxes.indexOf(to);
  if (bi < 0) return { game: { ...g, player: to, facing: dir, moves: g.moves + 1 }, pushed: null };
  const bx = nx + dx;
  const by = ny + dy;
  const beyond = by * l.w + bx;
  if (bx < 0 || by < 0 || bx >= l.w || by >= l.h || l.walls[beyond] || g.boxes.includes(beyond)) return { game: g.facing === dir ? g : { ...g, facing: dir }, pushed: null };
  const boxes = g.boxes.slice();
  boxes[bi] = beyond;
  return { game: { ...g, boxes, player: to, facing: dir, moves: g.moves + 1, pushes: g.pushes + 1 }, pushed: bi };
}

export const solved = (g: Game) => {
  const l = levelAt(g.level);
  return l.goals.every((c) => g.boxes.includes(c));
};

export const starsFor = (level: number, moves: number) => {
  const par = levelAt(level).par;
  return moves <= par ? 3 : moves <= Math.ceil(par * 1.5) ? 2 : 1;
};

/** Cells the panda can walk to without pushing, and the first step toward each (for tap-to-walk). */
export function pathTo(g: Game, target: number): Dir[] | null {
  const l = levelAt(g.level);
  if (l.walls[target] || g.boxes.includes(target)) return null;
  const prev = new Map<number, [number, Dir]>();
  const queue = [g.player];
  const seen = new Set([g.player]);
  while (queue.length) {
    const i = queue.shift()!;
    if (i === target) break;
    const x = i % l.w;
    const y = Math.floor(i / l.w);
    for (const d of Object.keys(DIRS) as Dir[]) {
      const [dx, dy] = DIRS[d];
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= l.w || ny >= l.h) continue;
      const j = ny * l.w + nx;
      if (seen.has(j) || l.walls[j] || g.boxes.includes(j)) continue;
      seen.add(j);
      prev.set(j, [i, d]);
      queue.push(j);
    }
  }
  if (!seen.has(target)) return null;
  const path: Dir[] = [];
  for (let c = target; c !== g.player; ) {
    const [p, d] = prev.get(c)!;
    path.unshift(d);
    c = p;
  }
  return path;
}

/**
 * Fewest moves to solve, by breadth-first search over (panda, baskets),
 * skipping baskets pushed into dead corners. For tests and level making.
 */
export function solve(level: Level, limit = 2_000_000): number | null {
  const { w, walls, goals } = level;
  const goalSet = new Set(goals);
  // Dead cells: a corner that isn't a mat.
  const dead = new Set<number>();
  for (let i = 0; i < walls.length; i++) {
    if (walls[i] || goalSet.has(i) || !level.inside[i]) continue;
    const u = walls[i - w];
    const d = walls[i + w];
    const lft = walls[i - 1];
    const r = walls[i + 1];
    if ((u || d) && (lft || r)) dead.add(i);
  }
  const key = (p: number, b: number[]) => p + "|" + b.join(",");
  const start = { p: level.player, b: level.boxes.slice().sort((a, b) => a - b), n: 0 };
  const seen = new Set([key(start.p, start.b)]);
  let frontier = [start];
  while (frontier.length) {
    const next: typeof frontier = [];
    for (const s of frontier) {
      if (goals.every((c) => s.b.includes(c))) return s.n;
      for (const [dx, dy] of Object.values(DIRS)) {
        const to = s.p + dx + dy * w;
        if (walls[to]) continue;
        let b = s.b;
        const bi = b.indexOf(to);
        if (bi >= 0) {
          const beyond = to + dx + dy * w;
          if (walls[beyond] || b.includes(beyond) || dead.has(beyond)) continue;
          b = b.slice();
          b[bi] = beyond;
          b.sort((a, c) => a - c);
        }
        const k = key(to, b);
        if (seen.has(k)) continue;
        seen.add(k);
        if (seen.size > limit) return null;
        next.push({ p: to, b, n: s.n + 1 });
      }
    }
    frontier = next;
  }
  return null;
}

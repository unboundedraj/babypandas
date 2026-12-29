/**
 * Dumpling Drop: drop dim sum into a bamboo steamer. Two of the same kind
 * that touch merge into the next kind up, from a pea to a giant panda bun.
 * If the steamer stays filled over the line for too long, the round ends.
 *
 * Plain TypeScript with its own small circle physics: gravity, walls, a
 * floor, circle contacts solved a few times per step, rolling. Fixed 60 Hz
 * steps (state changed in place); seeded, so a run replays the same.
 */

export const W = 360;
export const H = 560;
/** Pieces resting above this line too long end the round. */
export const LINE = 92;
export const DROP_Y = 46;
export const STEP = 1 / 60;
const GRAVITY = 1500;
const SUBSTEPS = 3;
const ITERATIONS = 4;
const OVER_TIME = 2;
const COOLDOWN = 0.55;

/** Kinds, smallest first: radius and name. Merging two of the last one clears them for a bonus. */
export const KINDS = [
  { r: 13, name: "Pea" },
  { r: 17, name: "Edamame" },
  { r: 22, name: "Sesame Ball" },
  { r: 27, name: "Shumai" },
  { r: 33, name: "Har Gow" },
  { r: 40, name: "Soup Dumpling" },
  { r: 47, name: "Bao Bun" },
  { r: 55, name: "Lotus Bun" },
  { r: 64, name: "Custard Tart" },
  { r: 74, name: "Mooncake" },
  { r: 86, name: "Panda Bun" },
] as const;
export const pointsFor = (level: number) => ((level + 1) * (level + 2)) / 2;

export interface Piece {
  id: number;
  level: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  age: number;
}

export type DropEvent =
  | { type: "drop"; level: number }
  | { type: "merge"; level: number; x: number; y: number; points: number }
  | { type: "panda"; x: number; y: number; points: number }
  | { type: "land"; x: number; y: number; level: number }
  | { type: "over" };

export interface State {
  pieces: Piece[];
  nextId: number;
  /** The piece waiting in the dropper (its kind), its x, and the one after. */
  current: number;
  next: number;
  aimX: number;
  cooldown: number;
  score: number;
  top: number;
  merges: number;
  /** Seconds the steamer has been filled over the line. */
  danger: number;
  phase: "play" | "over";
  seed: number;
  time: number;
  events: DropEvent[];
}

function rand(s: { seed: number }): number {
  s.seed = (s.seed + 0x6d2b79f5) >>> 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** Only the five smallest kinds come from the dropper, smaller ones more often. */
function nextKind(s: State) {
  const x = rand(s);
  return x < 0.3 ? 0 : x < 0.55 ? 1 : x < 0.76 ? 2 : x < 0.92 ? 3 : 4;
}

export function newGame(seed: number): State {
  const s: State = { pieces: [], nextId: 1, current: 0, next: 0, aimX: W / 2, cooldown: 0, score: 0, top: 0, merges: 0, danger: 0, phase: "play", seed: seed >>> 0, time: 0, events: [] };
  s.current = nextKind(s);
  s.next = nextKind(s);
  return s;
}

export const radius = (level: number) => KINDS[level].r;
/** Keeps the aim inside the steamer for the waiting piece. */
export const clampX = (level: number, x: number) => Math.max(radius(level), Math.min(W - radius(level), x));

export function aim(s: State, x: number) {
  s.aimX = clampX(s.current, x);
}

export function canDrop(s: State) {
  return s.phase === "play" && s.cooldown <= 0;
}

export function drop(s: State) {
  if (!canDrop(s)) return false;
  const x = clampX(s.current, s.aimX);
  s.pieces.push({ id: s.nextId++, level: s.current, x, y: DROP_Y, vx: 0, vy: 60, rot: 0, age: 0 });
  s.events.push({ type: "drop", level: s.current });
  s.top = Math.max(s.top, s.current);
  s.current = s.next;
  s.next = nextKind(s);
  s.aimX = clampX(s.current, s.aimX);
  s.cooldown = COOLDOWN;
  return true;
}

function physics(s: State, dt: number) {
  const ps = s.pieces;
  for (const p of ps) {
    p.vy += GRAVITY * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  for (let it = 0; it < ITERATIONS; it++) {
    // Walls and floor.
    for (const p of ps) {
      const r = radius(p.level);
      if (p.x < r) {
        p.x = r;
        if (p.vx < 0) p.vx *= -0.2;
      } else if (p.x > W - r) {
        p.x = W - r;
        if (p.vx > 0) p.vx *= -0.2;
      }
      if (p.y > H - r) {
        if (p.vy > 220 && it === 0) s.events.push({ type: "land", x: p.x, y: H, level: p.level });
        p.y = H - r;
        if (p.vy > 0) p.vy *= -0.15;
        p.vx *= 0.985;
        p.rot += (p.vx * dt) / r;
      }
    }
    // Contacts between pieces: push apart by mass, damp the closing speed.
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i];
        const b = ps[j];
        const ra = radius(a.level);
        const rb = radius(b.level);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        const min = ra + rb;
        if (d2 >= min * min || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const over = min - d;
        const ma = ra * ra;
        const mb = rb * rb;
        const ka = mb / (ma + mb);
        const kb = ma / (ma + mb);
        a.x -= nx * over * ka;
        a.y -= ny * over * ka;
        b.x += nx * over * kb;
        b.y += ny * over * kb;
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rv < 0) {
          const imp = -(1 + 0.1) * rv;
          a.vx -= nx * imp * ka;
          a.vy -= ny * imp * ka;
          b.vx += nx * imp * kb;
          b.vy += ny * imp * kb;
          // Tangential friction makes them roll.
          const tx = -ny;
          const ty = nx;
          const rt = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty;
          a.vx += tx * rt * 0.05;
          a.vy += ty * rt * 0.05;
          b.vx -= tx * rt * 0.05;
          b.vy -= ty * rt * 0.05;
          a.rot -= (rt * dt * 0.3) / ra;
          b.rot += (rt * dt * 0.3) / rb;
        }
      }
  }
  for (const p of ps) {
    p.vx *= 0.998;
    p.vy *= 0.998;
  }
}

function merges(s: State) {
  const ps = s.pieces;
  const used = new Set<number>();
  const born: Piece[] = [];
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    if (used.has(a.id)) continue;
    for (let j = i + 1; j < ps.length; j++) {
      const b = ps[j];
      if (used.has(b.id) || b.level !== a.level) continue;
      const min = radius(a.level) * 2 + 1.5;
      if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 > min * min) continue;
      used.add(a.id);
      used.add(b.id);
      const x = (a.x + b.x) / 2;
      const y = (a.y + b.y) / 2;
      s.merges++;
      if (a.level === KINDS.length - 1) {
        const points = 500;
        s.score += points;
        s.events.push({ type: "panda", x, y, points });
      } else {
        const level = a.level + 1;
        const points = pointsFor(level);
        s.score += points;
        s.top = Math.max(s.top, level);
        born.push({ id: s.nextId++, level, x: clampX(level, x), y: Math.min(y, H - radius(level)), vx: (a.vx + b.vx) / 2, vy: Math.min(0, (a.vy + b.vy) / 2) - 80, rot: 0, age: 1 });
        s.events.push({ type: "merge", level, x, y, points });
      }
      break;
    }
  }
  if (used.size) s.pieces = ps.filter((p) => !used.has(p.id)).concat(born);
}

export function step(s: State) {
  if (s.phase !== "play") return;
  s.time += STEP;
  s.cooldown = Math.max(0, s.cooldown - STEP);
  for (let k = 0; k < SUBSTEPS; k++) physics(s, STEP / SUBSTEPS);
  merges(s);
  for (const p of s.pieces) p.age += STEP;
  // Settled pieces (not just dropped) poking over the line count towards the end.
  const over = s.pieces.some((p) => p.age > 1.2 && p.y - radius(p.level) < LINE && Math.abs(p.vy) < 120);
  s.danger = over ? s.danger + STEP : Math.max(0, s.danger - STEP * 2);
  if (s.danger >= OVER_TIME) {
    s.phase = "over";
    s.events.push({ type: "over" });
  }
}

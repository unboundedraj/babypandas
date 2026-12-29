/**
 * Bamboo Rally: top-down kart racing. Three laps against three AI karts on
 * a looping track. Karts accelerate on their own; you steer and brake. Grass
 * slows you down, boost pads speed you up, and a drift held through a turn
 * gives a mini-turbo when you let go.
 *
 * Plain TypeScript, seeded AI wobble, fixed 60 Hz steps (state changed in
 * place). Tracks are closed loops of points (the centre line) with a width.
 */

export const STEP = 1 / 60;
export const LAPS = 3;
export const KART_R = 11;
const MAX_SPEED = 330;
const ACCEL = 240;
const BRAKE = 520;
const DRAG = 0.15;
const GRASS_MAX = 120;
const TURN = 2.7;
const GRIP = 9;
const DRIFT_GRIP = 2.2;
const BOOST_SPEED = 470;

export interface Track {
  id: string;
  name: string;
  /** Centre line as a closed loop of control points (smoothed). */
  points: [number, number][];
  width: number;
  /** Boost pads at these fractions of a lap. */
  boosts: number[];
  /** Scenery seed. */
  seed: number;
}

const loop = (pts: [number, number][], scale = 1): [number, number][] => pts.map(([x, y]) => [x * scale, y * scale]);

export const TRACKS: Track[] = [
  {
    id: "meadow",
    name: "Meadow Loop",
    points: loop([[300, 300], [900, 240], [1500, 300], [1750, 600], [1600, 950], [1150, 1000], [950, 760], [650, 900], [320, 900], [200, 600]]),
    width: 150,
    boosts: [0.12, 0.48, 0.8],
    seed: 3,
  },
  {
    id: "lantern",
    name: "Lantern Town",
    points: loop([[260, 260], [1000, 220], [1250, 520], [1700, 400], [1900, 760], [1650, 1150], [1100, 1050], [800, 1240], [380, 1150], [420, 800], [180, 600]]),
    width: 140,
    boosts: [0.08, 0.36, 0.62, 0.9],
    seed: 11,
  },
  {
    id: "mountain",
    name: "Mountain Pass",
    points: loop([[260, 300], [700, 180], [1150, 380], [1450, 200], [1900, 380], [1820, 820], [1400, 760], [1250, 1100], [1700, 1260], [1100, 1420], [600, 1300], [760, 900], [300, 820]]),
    width: 130,
    boosts: [0.18, 0.44, 0.7, 0.93],
    seed: 29,
  },
];

/** The smoothed centre line (Catmull-Rom through the points), with cumulative length. */
export interface Path {
  x: Float32Array;
  y: Float32Array;
  dist: Float32Array;
  length: number;
}
const paths = new Map<string, Path>();
export function pathOf(t: Track): Path {
  const hit = paths.get(t.id);
  if (hit) return hit;
  const P = t.points;
  const n = P.length;
  const per = 24;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n];
    const p1 = P[i];
    const p2 = P[(i + 1) % n];
    const p3 = P[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      const u = k / per;
      const u2 = u * u;
      const u3 = u2 * u;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
      xs.push(f(p0[0], p1[0], p2[0], p3[0]));
      ys.push(f(p0[1], p1[1], p2[1], p3[1]));
    }
  }
  const m = xs.length;
  const dist = new Float32Array(m + 1);
  for (let i = 1; i <= m; i++) dist[i] = dist[i - 1] + Math.hypot(xs[i % m] - xs[i - 1], ys[i % m] - ys[i - 1]);
  const p: Path = { x: Float32Array.from(xs), y: Float32Array.from(ys), dist, length: dist[m] };
  paths.set(t.id, p);
  return p;
}

/** The nearest point on the centre line: its index, distance along the lap, and distance off it. */
export function nearest(p: Path, x: number, y: number, hint = -1): { i: number; along: number; off: number } {
  const m = p.x.length;
  let best = 0;
  let bd = Infinity;
  const scan = hint < 0 ? m : 40;
  for (let k = 0; k < scan; k++) {
    const i = hint < 0 ? k : (hint - 20 + k + m) % m;
    const d = (p.x[i] - x) ** 2 + (p.y[i] - y) ** 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return { i: best, along: p.dist[best], off: Math.sqrt(bd) };
}

export interface Kart {
  id: number;
  name: string;
  ai: boolean;
  x: number;
  y: number;
  /** Heading (radians) and velocity. */
  a: number;
  vx: number;
  vy: number;
  steer: number;
  drift: number;
  boost: number;
  /** Lap progress: laps done and the path index last seen. */
  lap: number;
  idx: number;
  progress: number;
  /** Passed the half-way mark this lap (so a lap can't be cut short). */
  half: boolean;
  finished: number | null;
  offTrack: boolean;
  lane: number;
  skill: number;
}

export interface Input {
  left: boolean;
  right: boolean;
  brake: boolean;
  drift: boolean;
}
export const IDLE: Input = { left: false, right: false, brake: false, drift: false };

export type RallyEvent = { type: "go" } | { type: "boost"; kart: number } | { type: "turbo"; kart: number } | { type: "lap"; kart: number; lap: number } | { type: "finish"; kart: number; place: number; time: number } | { type: "bump"; x: number; y: number };

export interface State {
  track: Track;
  karts: Kart[];
  time: number;
  countdown: number;
  phase: "countdown" | "race" | "over";
  /** Boost pads used recently (kart id → seconds until it can boost again). */
  boostCool: Map<number, number>;
  places: number[];
  lapTimes: number[];
  lastLapAt: number;
  events: RallyEvent[];
}

const NAMES = ["Mochi", "Bao", "Dumpling"];

export function newRace(trackIndex: number, playerName = "You"): State {
  const track = TRACKS[trackIndex % TRACKS.length];
  const p = pathOf(track);
  const m = p.x.length;
  // Grid behind the start line, in two columns.
  const karts: Kart[] = [];
  for (let k = 0; k < 4; k++) {
    const i = (m - 4 - Math.floor(k / 2) * 5) % m;
    const j = (i + 1) % m;
    const dir = Math.atan2(p.y[j] - p.y[i], p.x[j] - p.x[i]);
    const side = k % 2 ? 1 : -1;
    const nx = -Math.sin(dir);
    const ny = Math.cos(dir);
    karts.push({
      id: k,
      name: k === 3 ? playerName : NAMES[k],
      ai: k !== 3,
      x: p.x[i] + nx * side * track.width * 0.22,
      y: p.y[i] + ny * side * track.width * 0.22,
      a: dir,
      vx: 0,
      vy: 0,
      steer: 0,
      drift: 0,
      boost: 0,
      lap: 0,
      idx: i,
      progress: -(p.length - p.dist[i]),
      half: false,
      finished: null,
      offTrack: false,
      lane: (side * 0.25) as number,
      skill: [0.9, 0.95, 0.985][k] ?? 1,
    });
  }
  return { track, karts, time: 0, countdown: 3, phase: "countdown", boostCool: new Map(), places: [], lapTimes: [], lastLapAt: 0, events: [] };
}

export const player = (s: State) => s.karts[3];

/** What an AI kart presses: steer at a point ahead on its lane, ease off into sharp turns. */
function aiInput(s: State, k: Kart): Input {
  const p = pathOf(s.track);
  const m = p.x.length;
  const sp = Math.hypot(k.vx, k.vy);
  const ahead = Math.floor(6 + sp / 28);
  const t = (k.idx + ahead) % m;
  const t2 = (t + 1) % m;
  const dir = Math.atan2(p.y[t2] - p.y[t], p.x[t2] - p.x[t]);
  const tx = p.x[t] - Math.sin(dir) * k.lane * s.track.width * 0.5;
  const ty = p.y[t] + Math.cos(dir) * k.lane * s.track.width * 0.5;
  const want = Math.atan2(ty - k.y, tx - k.x);
  let d = want - k.a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  // Curvature further ahead decides braking.
  const far = (k.idx + ahead * 2) % m;
  const far2 = (far + 1) % m;
  const dirFar = Math.atan2(p.y[far2] - p.y[far], p.x[far2] - p.x[far]);
  let bend = Math.abs(Math.atan2(Math.sin(dirFar - dir), Math.cos(dirFar - dir)));
  bend *= 1;
  const limit = MAX_SPEED * k.skill * (1 - Math.min(0.45, bend * 0.55));
  return { left: d < -0.04, right: d > 0.04, brake: sp > limit + 15, drift: false };
}

function updateProgress(s: State, k: Kart) {
  const p = pathOf(s.track);
  const m = p.x.length;
  const n = nearest(p, k.x, k.y, k.idx);
  const prev = k.idx;
  k.idx = n.i;
  k.offTrack = n.off > s.track.width / 2;
  if (n.i > m * 0.4 && n.i < m * 0.6) k.half = true;
  // Crossing the start line forwards (index wraps from the end to the start).
  if (prev > m * 0.8 && n.i < m * 0.2) {
    if (k.half || k.progress < 0) {
      if (k.progress >= 0) {
        k.lap++;
        s.events.push({ type: "lap", kart: k.id, lap: k.lap });
        if (!k.ai) {
          s.lapTimes.push(s.time - s.lastLapAt);
          s.lastLapAt = s.time;
        }
      }
      k.half = false;
      if (k.progress < 0) k.progress = 0;
    }
    if (k.lap >= LAPS && k.finished === null) {
      k.finished = s.time;
      s.places.push(k.id);
      s.events.push({ type: "finish", kart: k.id, place: s.places.length, time: s.time });
    }
  } else if (prev < m * 0.2 && n.i > m * 0.8 && k.progress >= 0) {
    // Backed over the line: undo.
    k.lap = Math.max(0, k.lap - 1);
  }
  k.progress = k.lap * p.length + p.dist[n.i];
}

/** Race order: finished karts by finish time, then the rest by progress. */
export function standings(s: State): Kart[] {
  return [...s.karts].sort((a, b) => {
    if (a.finished !== null || b.finished !== null) return (a.finished ?? Infinity) - (b.finished ?? Infinity);
    return b.progress - a.progress;
  });
}

function drive(s: State, k: Kart, input: Input) {
  const sp = Math.hypot(k.vx, k.vy);
  const fx = Math.cos(k.a);
  const fy = Math.sin(k.a);
  // Steering: stronger at medium speed.
  const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  k.steer += (steer - k.steer) * Math.min(1, STEP * 12);
  const turnRate = TURN * Math.min(1, sp / 90) * (k.drift > 0 ? 1.35 : 1);
  k.a += k.steer * turnRate * STEP;
  // Drifting: holding drift while turning at speed.
  const drifting = input.drift && Math.abs(steer) > 0 && sp > 160;
  if (drifting) k.drift += STEP;
  else if (k.drift > 0) {
    if (k.drift > 0.7) {
      k.boost = Math.max(k.boost, Math.min(1.2, k.drift * 0.8));
      s.events.push({ type: "turbo", kart: k.id });
    }
    k.drift = 0;
  }
  // Forward speed: always accelerating unless braking.
  let forward = k.vx * fx + k.vy * fy;
  let side = -k.vx * fy + k.vy * fx;
  const top = k.boost > 0 ? BOOST_SPEED : k.offTrack ? GRASS_MAX : MAX_SPEED * (k.ai ? k.skill : 1);
  if (input.brake) forward -= BRAKE * STEP;
  else if (forward < top) forward = Math.min(top, forward + ACCEL * STEP * (k.boost > 0 ? 2 : 1));
  if (forward > top) forward += (top - forward) * Math.min(1, STEP * (k.offTrack ? 4 : 1.5));
  forward -= forward * DRAG * STEP;
  forward = Math.max(-80, forward);
  // Sideways slip dies away (slower while drifting).
  side -= side * Math.min(1, (k.drift > 0 ? DRIFT_GRIP : GRIP) * STEP);
  k.vx = fx * forward - fy * side;
  k.vy = fy * forward + fx * side;
  k.x += k.vx * STEP;
  k.y += k.vy * STEP;
  k.boost = Math.max(0, k.boost - STEP);
}

export function step(s: State, input: Input) {
  if (s.phase === "over") return;
  if (s.phase === "countdown") {
    s.countdown -= STEP;
    if (s.countdown <= 0) {
      s.phase = "race";
      s.events.push({ type: "go" });
    }
    return;
  }
  s.time += STEP;
  const p = pathOf(s.track);
  for (const k of s.karts) {
    const done = k.finished !== null;
    const inp = done ? { ...IDLE, brake: !k.ai } : k.ai ? aiInput(s, k) : input;
    drive(s, k, done && k.ai ? aiInput(s, k) : inp);
    updateProgress(s, k);
    // Boost pads.
    const cool = s.boostCool.get(k.id) ?? 0;
    if (cool > 0) s.boostCool.set(k.id, cool - STEP);
    else
      for (const f of s.track.boosts) {
        const along = f * p.length;
        const here = p.dist[k.idx];
        if (Math.abs(here - along) < 26 && !k.offTrack) {
          k.boost = 1.1;
          s.boostCool.set(k.id, 1.5);
          s.events.push({ type: "boost", kart: k.id });
          break;
        }
      }
  }
  // Karts bump each other.
  for (let i = 0; i < s.karts.length; i++)
    for (let j = i + 1; j < s.karts.length; j++) {
      const a = s.karts[i];
      const b = s.karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d >= KART_R * 2 || d < 1e-6) continue;
      const nx = dx / d;
      const ny = dy / d;
      const push = (KART_R * 2 - d) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        a.vx += nx * rel * 0.5;
        a.vy += ny * rel * 0.5;
        b.vx -= nx * rel * 0.5;
        b.vy -= ny * rel * 0.5;
        if (rel < -60) s.events.push({ type: "bump", x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      }
    }
  // The race is over once you finish (the others finish in the order they're in).
  if (player(s).finished !== null) {
    for (const k of standings(s)) if (k.finished === null) {
      k.finished = s.time + 1 + s.places.length;
      s.places.push(k.id);
    }
    s.phase = "over";
  } else if (s.time > 600) s.phase = "over";
}

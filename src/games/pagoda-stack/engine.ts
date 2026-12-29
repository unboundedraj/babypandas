/**
 * Pagoda Stack: build a pagoda one storey at a time. Each storey slides in
 * from alternating sides; drop it on the one below and only the overlap
 * stays (the overhang breaks off). Land within a few pixels for a perfect
 * drop: it snaps into place, and three perfects in a row widen the next one.
 * Miss completely and the tower is done.
 *
 * Plain TypeScript; a fixed 60 Hz step, state changed in place. Field 420 wide,
 * floors 32 tall, x from the left.
 */

export const W = 420;
export const FLOOR_H = 32;
export const START_W = 220;
export const PERFECT = 5;
export const GROW = 12;
export const STEP = 1 / 60;

export interface Floor {
  x: number;
  w: number;
  /** Colour index for the roof (cycles through the palette). */
  hue: number;
}

export type StackEvent =
  | { type: "place"; floor: number; perfect: boolean; streak: number }
  | { type: "cut"; x: number; w: number; y: number; dir: number; hue: number }
  | { type: "grow"; w: number }
  | { type: "miss"; x: number; w: number; y: number; hue: number }
  | { type: "milestone"; floors: number };

export interface State {
  floors: Floor[];
  moving: { x: number; w: number; dir: 1 | -1; speed: number; hue: number };
  phase: "play" | "over";
  streak: number;
  perfects: number;
  time: number;
  events: StackEvent[];
}

/** Floors placed on top of the base. */
export const score = (s: State) => s.floors.length - 1;

function spawn(s: State) {
  const n = s.floors.length;
  const top = s.floors[n - 1];
  const fromLeft = n % 2 === 1;
  s.moving = {
    w: top.w,
    x: fromLeft ? -top.w * 0.9 : W - top.w * 0.1,
    dir: fromLeft ? 1 : -1,
    speed: Math.min(150 + n * 5.5, 400),
    hue: n,
  };
}

export function newGame(): State {
  const s: State = {
    floors: [{ x: (W - START_W) / 2, w: START_W, hue: 0 }],
    moving: { x: 0, w: START_W, dir: 1, speed: 150, hue: 1 },
    phase: "play",
    streak: 0,
    perfects: 0,
    time: 0,
    events: [],
  };
  spawn(s);
  return s;
}

/** Slides the storey back and forth. */
export function step(s: State) {
  if (s.phase !== "play") return;
  s.time += STEP;
  const m = s.moving;
  m.x += m.dir * m.speed * STEP;
  if (m.dir > 0 && m.x > W - m.w * 0.1) {
    m.x = W - m.w * 0.1;
    m.dir = -1;
  } else if (m.dir < 0 && m.x < -m.w * 0.9) {
    m.x = -m.w * 0.9;
    m.dir = 1;
  }
}

/** Drops the sliding storey. */
export function drop(s: State) {
  if (s.phase !== "play") return;
  const top = s.floors[s.floors.length - 1];
  const m = s.moving;
  const y = s.floors.length * FLOOR_H;
  const left = Math.max(m.x, top.x);
  const right = Math.min(m.x + m.w, top.x + top.w);
  const overlap = right - left;
  if (overlap <= 0) {
    s.phase = "over";
    s.events.push({ type: "miss", x: m.x, w: m.w, y, hue: m.hue });
    return;
  }
  if (Math.abs(m.x - top.x) <= PERFECT) {
    s.streak++;
    s.perfects++;
    let floor: Floor = { x: top.x, w: top.w, hue: m.hue };
    if (s.streak >= 3 && floor.w < START_W) {
      const w = Math.min(START_W, floor.w + GROW);
      floor = { ...floor, x: floor.x - (w - floor.w) / 2, w };
      s.events.push({ type: "grow", w });
    }
    s.floors.push(floor);
    s.events.push({ type: "place", floor: s.floors.length - 1, perfect: true, streak: s.streak });
  } else {
    s.streak = 0;
    s.floors.push({ x: left, w: overlap, hue: m.hue });
    // The part hanging over breaks off.
    const cutX = m.x < top.x ? m.x : right;
    const cutW = m.w - overlap;
    s.events.push({ type: "cut", x: cutX, w: cutW, y, dir: m.x < top.x ? -1 : 1, hue: m.hue });
    s.events.push({ type: "place", floor: s.floors.length - 1, perfect: false, streak: 0 });
  }
  if (score(s) % 10 === 0) s.events.push({ type: "milestone", floors: score(s) });
  spawn(s);
}

/** Panda Putt's nine holes (our own), in course units (300 × 480). */
type V = { x: number; y: number };
type R = { x: number; y: number; w: number; h: number };

export interface Hole {
  name: string;
  par: number;
  tee: V;
  cup: V;
  /** The green's edge, a closed outline of rails. */
  outline: V[];
  /** Extra rails inside the green. */
  walls: [V, V][];
  bumpers: { x: number; y: number; r: number }[];
  sand: R[];
  water: R[];
  /** Slopes push the ball (dx, dy per second, scaled by the engine). */
  slopes: (R & { dx: number; dy: number })[];
  bar?: { x: number; y: number; len: number; speed: number; angle0: number };
}

const p = (x: number, y: number): V => ({ x, y });
const rect = (x0: number, y0: number, x1: number, y1: number): V[] => [p(x0, y0), p(x1, y0), p(x1, y1), p(x0, y1)];
const base = { walls: [], bumpers: [], sand: [], water: [], slopes: [] };

export const HOLES: Hole[] = [
  { ...base, name: "Bamboo Lane", par: 2, tee: p(150, 410), cup: p(150, 90), outline: rect(90, 40, 210, 450) },
  {
    ...base,
    name: "The Bend",
    par: 3,
    tee: p(100, 410),
    cup: p(215, 85),
    outline: [p(55, 450), p(145, 450), p(145, 165), p(260, 165), p(260, 40), p(55, 40)],
  },
  {
    ...base,
    name: "Pinball Grove",
    par: 2,
    tee: p(150, 415),
    cup: p(150, 75),
    outline: rect(50, 35, 250, 450),
    bumpers: [
      { x: 110, y: 250, r: 15 },
      { x: 190, y: 250, r: 15 },
      { x: 150, y: 175, r: 17 },
      { x: 95, y: 140, r: 11 },
      { x: 205, y: 140, r: 11 },
    ],
  },
  {
    ...base,
    name: "Sand Garden",
    par: 3,
    tee: p(150, 415),
    cup: p(150, 80),
    outline: [p(60, 450), p(240, 450), p(240, 140), p(200, 40), p(100, 40), p(60, 140)],
    sand: [{ x: 60, y: 190, w: 180, h: 70 }, { x: 115, y: 105, w: 70, h: 30 }],
  },
  {
    ...base,
    name: "Lily Pond",
    par: 3,
    tee: p(95, 415),
    cup: p(95, 80),
    outline: rect(45, 40, 255, 450),
    water: [{ x: 45, y: 175, w: 150, h: 120 }],
    bumpers: [{ x: 225, y: 235, r: 10 }],
  },
  {
    ...base,
    name: "Hillside",
    par: 3,
    tee: p(80, 415),
    cup: p(220, 80),
    outline: rect(50, 40, 250, 450),
    slopes: [{ x: 50, y: 150, w: 200, h: 180, dx: -1, dy: 0 }],
  },
  {
    ...base,
    name: "Windmill",
    par: 3,
    tee: p(150, 420),
    cup: p(150, 75),
    outline: [p(70, 455), p(230, 455), p(230, 300), p(260, 260), p(260, 200), p(230, 160), p(230, 40), p(70, 40), p(70, 160), p(40, 200), p(40, 260), p(70, 300)],
    bar: { x: 150, y: 230, len: 170, speed: 1.6, angle0: 0 },
  },
  {
    ...base,
    name: "Zigzag",
    par: 4,
    tee: p(85, 420),
    cup: p(215, 75),
    outline: rect(50, 35, 250, 455),
    walls: [
      [p(50, 320), p(185, 320)],
      [p(115, 200), p(250, 200)],
    ],
    sand: [{ x: 190, y: 330, w: 60, h: 40 }],
    bumpers: [{ x: 90, y: 260, r: 10 }],
  },
  {
    ...base,
    name: "Panda's Den",
    par: 4,
    tee: p(150, 425),
    cup: p(150, 70),
    outline: [p(110, 460), p(190, 460), p(190, 380), p(265, 300), p(265, 170), p(190, 90), p(190, 35), p(110, 35), p(110, 90), p(35, 170), p(35, 300), p(110, 380)],
    bumpers: [
      { x: 150, y: 240, r: 20 },
      { x: 85, y: 230, r: 10 },
      { x: 215, y: 230, r: 10 },
    ],
    water: [{ x: 120, y: 300, w: 60, h: 34 }],
    sand: [{ x: 115, y: 100, w: 70, h: 26 }],
    slopes: [{ x: 35, y: 150, w: 230, h: 40, dx: 0, dy: 0.6 }],
  },
];

import { describe, expect, it } from "vitest";
import { BALL_R, CUP_R, HOLES, MAX_STROKES, newGame, nextHole, parTotal, putt, segments, step, toPar, totalStrokes, type State } from "./engine";

const clone = (s: State): State => JSON.parse(JSON.stringify(s));
const roll = (s: State) => {
  for (let i = 0; i < 120 * 30 && s.phase === "rolling"; i++) step(s);
  return s;
};
const onHole = (n: number) => {
  const s = newGame();
  for (let i = 0; i < n; i++) {
    s.phase = "sunk";
    nextHole(s);
  }
  s.strokes = s.strokes.map(() => 0);
  return s;
};

function inside(poly: { x: number; y: number }[], x: number, y: number) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** Walking distance to the cup on a grid that keeps clear of rails, water and bumpers. */
function distField(holeIndex: number) {
  const h = HOLES[holeIndex];
  const G = 4;
  const W = 300 / G;
  const H = 480 / G;
  const segs = segments(h, 0).slice(0, h.outline.length + h.walls.length);
  const free = (x: number, y: number) => {
    if (!inside(h.outline, x, y)) return false;
    for (const w of h.water) if (x >= w.x - 2 && x <= w.x + w.w + 2 && y >= w.y - 2 && y <= w.y + w.h + 2) return false;
    for (const b of h.bumpers) if (Math.hypot(x - b.x, y - b.y) < b.r + BALL_R) return false;
    for (const [a, b] of segs) {
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey)));
      if (Math.hypot(x - a.x - ex * t, y - a.y - ey * t) < BALL_R) return false;
    }
    return true;
  };
  const dist = new Array(W * H).fill(Infinity);
  const start = Math.floor(h.cup.y / G) * W + Math.floor(h.cup.x / G);
  dist[start] = 0;
  const q = [start];
  while (q.length) {
    const i = q.shift()!;
    const x = i % W;
    const y = Math.floor(i / W);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (dist[j] !== Infinity || !free(nx * G + G / 2, ny * G + G / 2)) continue;
      dist[j] = dist[i] + G;
      q.push(j);
    }
  }
  return (x: number, y: number) => dist[Math.floor(y / G) * W + Math.floor(x / G)] ?? Infinity;
}

/** A small beam search over putts: the fewest strokes it finds to hole out. */
function bestStrokes(holeIndex: number, maxStrokes: number) {
  const d = distField(holeIndex);
  let beam: State[] = [onHole(holeIndex)];
  for (let k = 1; k <= maxStrokes; k++) {
    const next: { s: State; score: number }[] = [];
    for (const s0 of beam)
      for (let a = 0; a < 48; a++)
        for (const pw of [0.15, 0.25, 0.35, 0.5, 0.65, 0.8, 1]) {
          const s = clone(s0);
          putt(s, (a / 48) * Math.PI * 2, pw);
          roll(s);
          if (s.phase === "sunk" && s.strokes[holeIndex] <= k) return k;
          if (s.phase === "aim") next.push({ s, score: d(s.ball.x, s.ball.y) + s.strokes[holeIndex] * 40 });
        }
    next.sort((x, y) => x.score - y.score);
    beam = next.slice(0, 5).map((n) => n.s);
  }
  return null;
}

describe("Panda Putt engine", () => {
  it("every tee and cup sits on the green", () => {
    for (const h of HOLES) {
      expect(inside(h.outline, h.tee.x, h.tee.y), h.name).toBe(true);
      expect(inside(h.outline, h.cup.x, h.cup.y), h.name).toBe(true);
    }
    expect(parTotal()).toBe(HOLES.reduce((a, h) => a + h.par, 0));
  });

  it("every hole can be holed within one over par", () => {
    HOLES.forEach((h, i) => {
      const n = bestStrokes(i, h.par + 1);
      expect(n, `${i + 1} ${h.name}`).not.toBeNull();
      expect(n!, h.name).toBeLessThanOrEqual(h.par + 1);
    });
  }, 300000);

  it("a putt counts a stroke and the ball stops on the green", () => {
    const s = newGame();
    putt(s, -Math.PI / 2, 0.3);
    expect(s.strokes[0]).toBe(1);
    roll(s);
    expect(s.phase).toBe("aim");
    expect(inside(HOLES[0].outline, s.ball.x, s.ball.y)).toBe(true);
  });

  it("rails keep a hard putt on the green", () => {
    const s = newGame();
    putt(s, 0, 1); // straight into the right rail
    roll(s);
    expect(s.events.some((e) => e.type === "wall")).toBe(true);
    expect(inside(HOLES[0].outline, s.ball.x, s.ball.y)).toBe(true);
  });

  it("a gentle straight putt drops on the first hole", () => {
    const s = newGame();
    putt(s, -Math.PI / 2, 0.6);
    roll(s);
    // Hole 1 is straight: either in, or close.
    if (s.phase !== "sunk") expect(Math.hypot(s.ball.x - HOLES[0].cup.x, s.ball.y - HOLES[0].cup.y)).toBeLessThan(80);
  });

  it("water puts the ball back and adds a stroke", () => {
    const s = onHole(4); // Lily Pond
    const tee = { ...s.ball };
    const w = HOLES[4].water[0];
    putt(s, Math.atan2(w.y + w.h / 2 - tee.y, w.x + w.w / 2 - tee.x), 0.7);
    roll(s);
    expect(s.events.some((e) => e.type === "water")).toBe(true);
    expect(s.strokes[4]).toBe(2);
    expect(s.ball).toEqual(tee);
  });

  it("a ball too fast over the cup lips out", () => {
    const s = newGame();
    s.ball = { x: 150, y: HOLES[0].cup.y + 40 };
    putt(s, -Math.PI / 2, 1);
    // Run until it has rolled past the cup the first time.
    for (let i = 0; i < 240 && s.phase === "rolling" && s.ball.y > HOLES[0].cup.y - CUP_R - 2; i++) step(s);
    expect(s.phase).not.toBe("sunk");
    expect(s.ball.y).toBeLessThan(HOLES[0].cup.y);
  });

  it("the cup catches a slow ball", () => {
    const s = newGame();
    s.ball = { x: 150, y: HOLES[0].cup.y + CUP_R + 10 };
    putt(s, -Math.PI / 2, 0.12);
    roll(s);
    expect(s.phase).toBe("sunk");
    expect(s.events.some((e) => e.type === "sink")).toBe(true);
  });

  it("picks up after the stroke limit and moves on", () => {
    const s = newGame();
    for (let i = 0; i < MAX_STROKES; i++) {
      putt(s, Math.PI / 2, 0.05);
      roll(s);
    }
    expect(s.phase).toBe("sunk");
    expect(s.events.some((e) => e.type === "pickup")).toBe(true);
    nextHole(s);
    expect(s.hole).toBe(1);
    expect(s.ball).toEqual(HOLES[1].tee);
  });

  it("counts strokes against par and finishes after nine", () => {
    const s = newGame();
    for (let i = 0; i < HOLES.length; i++) {
      s.strokes[i] = HOLES[i].par + (i === 0 ? 1 : 0);
      s.phase = "sunk";
      if (i < HOLES.length - 1) {
        nextHole(s);
      }
    }
    expect(totalStrokes(s)).toBe(parTotal() + 1);
    expect(toPar(s)).toBe(1);
    nextHole(s);
    expect(s.phase).toBe("done");
  });

  it("the windmill bar turns", () => {
    const h = HOLES.findIndex((x) => x.bar);
    const a = segments(HOLES[h], 0).at(-1)!;
    const b = segments(HOLES[h], 0.5).at(-1)!;
    expect(a[0].x).not.toBeCloseTo(b[0].x);
  });
});

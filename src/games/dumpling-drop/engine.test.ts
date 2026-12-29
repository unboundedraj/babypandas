import { describe, expect, it } from "vitest";
import { H, KINDS, LINE, W, aim, clampX, drop, newGame, pointsFor, radius, step, type State } from "./engine";

const run = (s: State, seconds: number) => {
  for (let i = 0; i < seconds * 60 && s.phase === "play"; i++) step(s);
};

describe("Dumpling Drop", () => {
  it("loads only the small kinds and keeps the aim inside the steamer", () => {
    const s = newGame(1);
    for (let i = 0; i < 50; i++) {
      expect(s.current).toBeLessThanOrEqual(4);
      s.cooldown = 0;
      drop(s);
    }
    aim(s, -100);
    expect(s.aimX).toBe(radius(s.current));
    aim(s, 9999);
    expect(s.aimX).toBe(W - radius(s.current));
    expect(clampX(10, 0)).toBe(KINDS[10].r);
  });

  it("drops fall and come to rest on the floor, inside the walls", () => {
    const s = newGame(2);
    s.current = 3;
    aim(s, 40);
    drop(s);
    run(s, 3);
    const p = s.pieces[0];
    expect(p.y).toBeCloseTo(H - radius(3), 0);
    expect(Math.abs(p.vy)).toBeLessThan(30);
    expect(p.x).toBeGreaterThanOrEqual(radius(3) - 0.01);
  });

  it("waits a moment between drops", () => {
    const s = newGame(3);
    expect(drop(s)).toBe(true);
    expect(drop(s)).toBe(false);
    run(s, 0.6);
    expect(drop(s)).toBe(true);
  });

  it("two of a kind that touch merge into the next kind and score", () => {
    const s = newGame(4);
    s.pieces = [
      { id: 1, level: 2, x: 150, y: H - 22, vx: 0, vy: 0, rot: 0, age: 1 },
      { id: 2, level: 2, x: 150 + 43, y: H - 22, vx: 0, vy: 0, rot: 0, age: 1 },
    ];
    s.nextId = 3;
    step(s);
    expect(s.pieces).toHaveLength(1);
    expect(s.pieces[0].level).toBe(3);
    expect(s.score).toBe(pointsFor(3));
    expect(s.events.some((e) => e.type === "merge")).toBe(true);
  });

  it("two panda buns clear for a bonus", () => {
    const s = newGame(5);
    const r = radius(10);
    s.pieces = [
      { id: 1, level: 10, x: r, y: H - r, vx: 0, vy: 0, rot: 0, age: 1 },
      { id: 2, level: 10, x: r * 3 - 1, y: H - r, vx: 0, vy: 0, rot: 0, age: 1 },
    ];
    step(s);
    expect(s.pieces).toHaveLength(0);
    expect(s.events.some((e) => e.type === "panda")).toBe(true);
  });

  it("pieces never sink into each other for long (a pile holds up)", () => {
    const s = newGame(6);
    for (let i = 0; i < 26; i++) {
      aim(s, 40 + ((i * 53) % (W - 80)));
      s.cooldown = 0;
      drop(s);
      run(s, 0.5);
    }
    run(s, 2);
    for (let i = 0; i < s.pieces.length; i++)
      for (let j = i + 1; j < s.pieces.length; j++) {
        const a = s.pieces[i];
        const b = s.pieces[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        expect(d).toBeGreaterThan((radius(a.level) + radius(b.level)) * 0.85);
      }
    for (const p of s.pieces) expect(p.y).toBeLessThanOrEqual(H - radius(p.level) + 0.5);
  });

  it("ends when the steamer stays filled over the line", () => {
    const s = newGame(7);
    let guard = 0;
    while (s.phase === "play" && guard++ < 400) {
      s.cooldown = 0;
      s.current = 4;
      aim(s, W / 2 + ((guard % 5) - 2) * 50);
      drop(s);
      run(s, 0.3);
    }
    expect(s.phase).toBe("over");
    expect(s.pieces.some((p) => p.y - radius(p.level) < LINE)).toBe(true);
  });

  it("replays the same for the same seed and inputs", () => {
    const play = () => {
      const s = newGame(9);
      for (let i = 0; i < 30; i++) {
        aim(s, 30 + ((i * 71) % 300));
        s.cooldown = 0;
        drop(s);
        run(s, 0.4);
      }
      return JSON.stringify([s.score, s.pieces.map((p) => [p.level, Math.round(p.x), Math.round(p.y)])]);
    };
    expect(play()).toBe(play());
  });
});

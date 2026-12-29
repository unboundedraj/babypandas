import { describe, expect, it } from "vitest";
import { STEP, WHEEL_R, ground, head, metres, newGame, step, tilt, type Input, type State } from "./engine";

const run = (s: State, seconds: number, input: Input) => {
  for (let i = 0; i < seconds / STEP && s.phase !== "over"; i++) step(s, input);
};
const GAS = { gas: true, brake: false };
const NONE = { gas: false, brake: false };

describe("Panda Drive", () => {
  it("has the same hills for the same seed, flat at the start", () => {
    expect(ground(4, 1234)).toBe(ground(4, 1234));
    expect(ground(4, 1234)).not.toBe(ground(5, 1234));
    expect(ground(4, 100)).toBe(ground(4, 250));
  });

  it("waits for the first press, then sits on its wheels", () => {
    const s = newGame(1);
    run(s, 1, NONE);
    expect(s.phase).toBe("ready");
    run(s, 0.1, GAS);
    expect(s.phase).toBe("drive");
    run(s, 2, NONE);
    for (const w of [0, 1]) expect(s.pts[w].y).toBeCloseTo(ground(1, s.pts[w].x) - WHEEL_R, -1);
    expect(Math.abs(tilt(s))).toBeLessThan(0.15);
  });

  it("gas drives forward, brake slows it down", () => {
    const s = newGame(2);
    run(s, 3, GAS);
    const x = s.pts[0].x;
    expect(metres(s)).toBeGreaterThan(5);
    const v0 = s.pts[0].x - s.pts[0].px;
    run(s, 0.5, { gas: false, brake: true });
    const v = s.pts[0].x - s.pts[0].px;
    expect(v).toBeLessThan(v0 * 0.6);
    expect(s.pts[0].x).toBeGreaterThan(x);
  });

  it("burns fuel, faster with the gas down, and stops when it runs out", () => {
    const a = newGame(3);
    const b = newGame(3);
    run(a, 0.1, GAS);
    run(b, 0.1, GAS);
    for (const t of [a, b]) {
      t.pickups = [];
      t.nextPickup = 1e9;
    }
    run(a, 5, GAS);
    run(b, 5, NONE);
    expect(a.fuel).toBeLessThan(b.fuel);
    const c = newGame(3);
    run(c, 0.1, GAS);
    c.fuel = 0.01;
    c.pickups = [];
    c.nextPickup = 1e9;
    run(c, 30, GAS);
    expect(c.phase).toBe("over");
    expect(c.why).toBe("fuel");
  });

  it("landing upside down on the panda's head ends the run", () => {
    const s = newGame(4);
    run(s, 0.1, GAS);
    // Turn the buggy upside down (half a turn about its middle) and lift it a little.
    const cx = s.pts.reduce((n, p) => n + p.x, 0) / 4;
    const cy = s.pts.reduce((n, p) => n + p.y, 0) / 4;
    for (const p of s.pts) {
      p.x = 2 * cx - p.x;
      p.y = 2 * cy - p.y - 40;
      p.px = p.x;
      p.py = p.y;
    }
    run(s, 3, NONE);
    expect(s.phase).toBe("over");
    expect(s.why).toBe("head");
  });

  it("gas in the air tips the nose up, brake tips it down", () => {
    const tipped = (input: Input) => {
      const s = newGame(5);
      run(s, 0.1, GAS);
      for (const p of s.pts) {
        p.y -= 300;
        p.py = p.y;
      }
      s.onGround = [false, false];
      const t0 = tilt(s);
      run(s, 0.3, input);
      return tilt(s) - t0;
    };
    expect(tipped(GAS)).toBeLessThan(-0.05);
    expect(tipped({ gas: false, brake: true })).toBeGreaterThan(0.05);
  });

  it("picks up coins and fuel on the way", () => {
    const s = newGame(6);
    run(s, 0.1, GAS);
    s.fuel = 50;
    s.pickups.push({ id: 900, x: s.pts[1].x + 10, y: s.pts[1].y, kind: "fuel", taken: false }, { id: 901, x: s.pts[0].x, y: s.pts[0].y, kind: "coin", taken: false });
    step(s, NONE);
    expect(s.fuel).toBeGreaterThan(99);
    expect(s.coins).toBe(1);
  });

  it("a gas-only drive gets a fair way over the hills", () => {
    const s = newGame(7);
    run(s, 40, GAS);
    expect(metres(s)).toBeGreaterThan(60);
    expect(head(s).y).toBeLessThan(ground(7, head(s).x) + 5);
  });
});

import { describe, expect, it } from "vitest";
import { GROW, START_W, W, drop, newGame, score, step } from "./engine";

describe("Pagoda Stack", () => {
  it("slides the storey in from alternating sides and back", () => {
    const s = newGame();
    expect(s.moving.dir).toBe(1);
    expect(s.moving.x).toBeLessThan(0);
    for (let i = 0; i < 600; i++) {
      step(s);
      expect(s.moving.x).toBeGreaterThanOrEqual(-s.moving.w * 0.9 - 1e-6);
      expect(s.moving.x).toBeLessThanOrEqual(W - s.moving.w * 0.1 + 1e-6);
    }
    // Next storey comes from the other side.
    s.moving.x = s.floors[0].x;
    drop(s);
    expect(s.moving.dir).toBe(-1);
    expect(s.moving.x).toBeGreaterThan(W / 2);
  });

  it("a perfect drop snaps into place and keeps the width", () => {
    const s = newGame();
    s.moving.x = s.floors[0].x + 3;
    drop(s);
    expect(score(s)).toBe(1);
    expect(s.floors[1]).toMatchObject({ x: s.floors[0].x, w: START_W });
    expect(s.events.some((e) => e.type === "place" && e.perfect)).toBe(true);
  });

  it("an offset drop keeps only the overlap and cuts the overhang off", () => {
    const s = newGame();
    const base = s.floors[0];
    s.moving.x = base.x + 40;
    drop(s);
    expect(s.floors[1]).toMatchObject({ x: base.x + 40, w: START_W - 40 });
    const cut = s.events.find((e) => e.type === "cut");
    expect(cut).toMatchObject({ x: base.x + base.w, w: 40, dir: 1 });
    // The next storey is as wide as the new top.
    expect(s.moving.w).toBe(START_W - 40);
  });

  it("three perfects in a row widen the next storey (up to the start width)", () => {
    const s = newGame();
    s.moving.x = s.floors[0].x + 60;
    drop(s);
    const narrow = s.floors[1].w;
    for (let i = 0; i < 3; i++) {
      s.moving.x = s.floors[s.floors.length - 1].x;
      drop(s);
    }
    expect(s.floors[s.floors.length - 1].w).toBe(narrow + GROW);
    expect(s.events.some((e) => e.type === "grow")).toBe(true);
  });

  it("missing completely ends the game", () => {
    const s = newGame();
    s.moving.x = s.floors[0].x + START_W + 5;
    drop(s);
    expect(s.phase).toBe("over");
    expect(score(s)).toBe(0);
    drop(s);
    expect(s.floors).toHaveLength(1);
  });

  it("speeds up as the tower grows", () => {
    const s = newGame();
    const first = s.moving.speed;
    for (let i = 0; i < 20; i++) {
      s.moving.x = s.floors[s.floors.length - 1].x;
      drop(s);
    }
    expect(s.moving.speed).toBeGreaterThan(first + 80);
    expect(s.events.some((e) => e.type === "milestone")).toBe(true);
  });
});

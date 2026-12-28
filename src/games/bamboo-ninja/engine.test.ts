import { describe, expect, it } from "vitest";
import { H, KINDS, LIVES, NO_INPUT, W, ZEN_SECONDS, hits, newGame, step, type Input, type Item, type Kind, type State } from "./engine";

const item = (s: State, kind: Kind, x: number, y: number): Item => {
  const it: Item = { id: s.nextId++, kind, x, y, vx: 0, vy: 0, a: 0, spin: 0, cut: false };
  s.items.push(it);
  return it;
};
/** Stop new throws for a while, so a test controls what's on the field. */
const quiet = (s: State) => {
  s.nextThrow = 999;
};
const swipe = (x1: number, y1: number, x2: number, y2: number, stroke = 1): Input => ({ cuts: [[x1, y1, x2, y2]], stroke });

describe("bamboo ninja engine", () => {
  it("throws things up from below", () => {
    const s = newGame(1);
    for (let i = 0; i < 60; i++) step(s, NO_INPUT);
    expect(s.items.length).toBeGreaterThan(0);
    for (const it of s.items) expect(it.vy).toBeLessThan(0);
    // They rise into view.
    for (let i = 0; i < 40; i++) step(s, NO_INPUT);
    expect(s.items.some((it) => it.y < H)).toBe(true);
  });

  it("a segment through an item slices it; one beside it doesn't", () => {
    expect(hits(0, 100, 200, 100, 100, 110, 20)).toBe(true);
    expect(hits(0, 100, 200, 100, 100, 140, 20)).toBe(false);
    expect(hits(0, 0, 10, 0, 100, 0, 20)).toBe(false);
    const s = newGame(2);
    quiet(s);
    const p = item(s, "peach", 300, 300);
    step(s, swipe(250, 300, 350, 300));
    expect(p.cut).toBe(true);
    expect(s.score).toBe(KINDS.peach.points);
    expect(s.events.some((e) => e.type === "slice" && e.kind === "peach")).toBe(true);
  });

  it("dropping a fruit costs a life in Classic; three drops end the run", () => {
    const s = newGame(3);
    quiet(s);
    for (let k = 0; k < LIVES; k++) {
      const it = item(s, "mango", 200, H + 79);
      it.vy = 50;
      step(s, NO_INPUT);
    }
    expect(s.lives).toBe(0);
    expect(s.phase).toBe("over");
  });

  it("a dropped firecracker costs nothing; slicing one ends Classic", () => {
    const s = newGame(4);
    quiet(s);
    const f = item(s, "firecracker", 200, H + 79);
    f.vy = 50;
    step(s, NO_INPUT);
    expect(s.lives).toBe(LIVES);
    item(s, "firecracker", 300, 300);
    step(s, swipe(250, 300, 350, 300));
    expect(s.phase).toBe("over");
    expect(s.events.some((e) => e.type === "boom")).toBe(true);
  });

  it("Zen has no firecrackers and no lives, and ends after ninety seconds", () => {
    const s = newGame(5, "zen");
    let crackers = 0;
    for (let i = 0; i < 60 * ZEN_SECONDS + 10 && s.phase === "play"; i++) {
      step(s, NO_INPUT);
      crackers += s.items.filter((it) => it.kind === "firecracker").length;
    }
    expect(crackers).toBe(0);
    expect(s.lives).toBe(LIVES);
    expect(s.phase).toBe("over");
    expect(s.time).toBeGreaterThanOrEqual(ZEN_SECONDS - 0.05);
  });

  it("three or more in one swipe is a combo with bonus points", () => {
    const s = newGame(6);
    quiet(s);
    for (const x of [150, 250, 350, 450]) item(s, "bao", x, 300);
    step(s, swipe(100, 300, 500, 300, 7));
    expect(s.score).toBe(4);
    // The combo is counted when the swipe ends.
    step(s, NO_INPUT);
    expect(s.score).toBe(8);
    expect(s.events.some((e) => e.type === "combo" && e.count === 4)).toBe(true);
  });

  it("two slices don't make a combo", () => {
    const s = newGame(7);
    quiet(s);
    for (const x of [200, 300]) item(s, "bao", x, 300);
    step(s, swipe(150, 300, 350, 300, 3));
    step(s, NO_INPUT);
    expect(s.score).toBe(2);
  });

  it("the golden peach doubles points; the frost lotus slows the world", () => {
    const s = newGame(8);
    quiet(s);
    item(s, "golden", 300, 300);
    step(s, swipe(250, 300, 350, 300));
    expect(s.double).toBeGreaterThan(5);
    item(s, "peach", 300, 200);
    step(s, swipe(250, 200, 350, 200, 2));
    expect(s.score).toBe(KINDS.golden.points + 2);

    const t = newGame(9);
    quiet(t);
    item(t, "lotus", 300, 300);
    step(t, swipe(250, 300, 350, 300));
    const fall = item(t, "peach", 100, 100);
    const y0 = fall.y;
    for (let i = 0; i < 30; i++) step(t, NO_INPUT);
    const slowDrop = fall.y - y0;
    const u = newGame(9);
    quiet(u);
    const fast = item(u, "peach", 100, 100);
    for (let i = 0; i < 30; i++) step(u, NO_INPUT);
    expect(slowDrop).toBeLessThan((fast.y - 100) * 0.6);
  });

  it("throws land inside the field, and replay exactly from a seed", () => {
    const run = () => {
      const s = newGame(42);
      let maxX = 0;
      let minX = W;
      for (let i = 0; i < 60 * 30; i++) {
        step(s, NO_INPUT);
        for (const it of s.items) if (it.y < H) {
          maxX = Math.max(maxX, it.x);
          minX = Math.min(minX, it.x);
        }
      }
      return { key: `${s.time.toFixed(3)}:${s.nextId}:${s.lives}`, maxX, minX };
    };
    const a = run();
    expect(a.key).toBe(run().key);
    expect(a.minX).toBeGreaterThan(-40);
    expect(a.maxX).toBeLessThan(W + 40);
  });
});

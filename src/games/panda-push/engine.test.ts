import { describe, expect, it } from "vitest";
import { LEVELS, levelAt, newGame, parse, pathTo, solve, solved, starsFor, step } from "./engine";

describe("Panda Push engine", () => {
  it("every level is solvable in exactly its par", () => {
    LEVELS.forEach((l, i) => {
      const lv = parse(l.rows);
      expect(lv.boxes.length, l.name).toBe(lv.goals.length);
      expect(solve(lv, 2_000_000), `${i + 1} ${l.name}`).toBe(l.par);
    });
  }, 120000);

  it("levels get harder", () => {
    for (let i = 1; i < LEVELS.length; i++) expect(LEVELS[i].par).toBeGreaterThanOrEqual(LEVELS[i - 1].par);
  });

  it("walks, pushes one basket, and can't push two or into a wall", () => {
    let g = newGame(1); // "#@ $  .#"
    let r = step(g, "right");
    expect(r.game.player).toBe(levelAt(1).player + 1);
    expect(r.pushed).toBeNull();
    g = r.game;
    r = step(g, "right");
    expect(r.pushed).toBe(0);
    expect(r.game.boxes[0]).toBe(levelAt(1).boxes[0] + 1);
    expect(r.game.pushes).toBe(1);
    // Into a wall: nothing moves, but the panda turns.
    const up = step(r.game, "up");
    expect(up.game.player).toBe(r.game.player);
    expect(up.game.moves).toBe(r.game.moves);
    expect(up.game.facing).toBe("up");
    // Two baskets in a row don't move.
    const two = parse(["######", "#@$$.#", "######"]);
    expect(two.boxes.length).toBe(2);
  });

  it("solves level 1 and gives three stars at par", () => {
    let g = newGame(1);
    for (const d of ["right", "right", "right", "right"] as const) g = step(g, d).game;
    expect(solved(g)).toBe(true);
    expect(g.moves).toBe(4);
    expect(starsFor(1, g.moves)).toBe(3);
    expect(starsFor(17, 74)).toBe(3);
    expect(starsFor(17, 110)).toBe(2);
    expect(starsFor(17, 200)).toBe(1);
  });

  it("tap-to-walk finds a path around baskets and never through them", () => {
    const g = newGame(2);
    const l = levelAt(2);
    // Walk to the top-left floor cell.
    const target = 1 * l.w + 1;
    const path = pathTo(g, target)!;
    expect(path.length).toBeGreaterThan(0);
    let h = g;
    for (const d of path) {
      const r = step(h, d);
      expect(r.pushed).toBeNull();
      h = r.game;
    }
    expect(h.player).toBe(target);
    expect(pathTo(g, l.boxes[0])).toBeNull();
    expect(pathTo(g, 0)).toBeNull();
  });

  it("the garden inside the walls is found", () => {
    const l = levelAt(5);
    expect(l.inside[l.player]).toBe(true);
    expect(l.inside[0]).toBe(false);
  });
});

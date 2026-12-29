import { describe, expect, it } from "vitest";
import { COLS, DANGER, LAUNCH, R, W, cellCenter, clampAim, colorsLeft, fire, lowerCeiling, neighbours, newGame, rowCells, step, swap, trace, type State } from "./engine";

const run = (s: State, n = 400) => {
  for (let i = 0; i < n && s.shot; i++) step(s);
};
const aimAt = (s: State, x: number, y: number) => Math.atan2(LAUNCH.y - y, x - LAUNCH.x);
const empty = (s: State, rows: number) => {
  s.grid = Array.from({ length: rows }, () => Array(COLS).fill(-1));
};

describe("Lantern Pop", () => {
  it("starts with a cluster and loads only colours on the board", () => {
    const s = newGame(1);
    expect(s.grid.length).toBeGreaterThanOrEqual(5);
    const left = colorsLeft(s);
    expect(left).toContain(s.current);
    expect(left).toContain(s.next);
    expect(newGame(1).grid).toEqual(s.grid);
  });

  it("has proper hex neighbours (six inside, rows alternate)", () => {
    const s = newGame(1);
    expect(neighbours(s, 2, 4)).toHaveLength(6);
    expect(rowCells(s, 0)).toBe(COLS);
    expect(rowCells(s, 1)).toBe(COLS - 1);
    // Neighbours really are next to each other.
    for (const [r, c] of neighbours(s, 3, 5)) {
      const a = cellCenter(s, 3, 5);
      const b = cellCenter(s, r, c);
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(2 * R, 0);
    }
  });

  it("keeps aim inside the fan", () => {
    expect(clampAim(0)).toBeGreaterThan(0.1);
    expect(clampAim(Math.PI)).toBeLessThan(Math.PI - 0.1);
    expect(clampAim(-1)).toBeGreaterThan(0);
  });

  it("a shot sticks to the top or the cluster and snaps to a free cell", () => {
    const s = newGame(2);
    empty(s, 1);
    s.grid[0][5] = 0;
    s.current = 1;
    fire(s, Math.PI / 2);
    run(s);
    expect(s.shot).toBeNull();
    const placed = s.grid.flatMap((row, r) => row.map((v, c) => ({ v, r, c }))).filter((x) => x.v === 1);
    expect(placed).toHaveLength(1);
    expect(placed[0].r).toBe(1);
  });

  it("pops three of a colour and drops what no longer hangs from the top", () => {
    const s = newGame(3);
    empty(s, 4);
    // Top row: two reds (colour 0) side by side; below them a blue hanging only from the reds.
    s.grid[0][4] = 0;
    s.grid[0][5] = 0;
    s.grid[1][4] = 2; // shifted row: touches (0,4) and (0,5)
    s.grid[2][4] = 3; // hangs from the blue
    s.grid[0][0] = 1; // keeps the board from clearing
    s.current = 0;
    const target = cellCenter(s, 0, 6);
    fire(s, aimAt(s, target.x, target.y + 20));
    run(s);
    const pop = s.events.find((e) => e.type === "pop");
    expect(pop && pop.type === "pop" && pop.cells.length).toBeGreaterThanOrEqual(3);
    const drop = s.events.find((e) => e.type === "drop");
    expect(drop && drop.type === "drop" && drop.cells.length).toBe(2);
    expect(s.grid[1]?.[4] ?? -1).toBe(-1);
    expect(s.score).toBeGreaterThan(0);
  });

  it("brings the cluster down a row after enough shots without a pop", () => {
    const s = newGame(4);
    const rows = s.grid.length;
    lowerCeiling(s);
    expect(s.grid.length).toBe(rows + 1);
    expect(s.grid[0].slice(0, rowCells(s, 0)).every((v) => v >= 0)).toBe(true);
  });

  it("ends when the cluster reaches the line", () => {
    const s = newGame(5);
    let guard = 0;
    while (s.phase === "play" && guard++ < 40) {
      lowerCeiling(s);
      s.misses = 0;
      fire(s, Math.PI / 2);
      run(s);
    }
    expect(s.phase).toBe("over");
    const low = s.grid.reduce((m, row, r) => (row.some((v) => v >= 0) ? r : m), 0);
    expect(cellCenter(s, low, 0).y + R).toBeGreaterThan(DANGER);
  });

  it("clearing the board starts the next level", () => {
    const s = newGame(6);
    empty(s, 1);
    s.grid[0][5] = 2;
    s.grid[0][6] = 2;
    s.current = 2;
    const t = cellCenter(s, 0, 7);
    fire(s, aimAt(s, t.x, t.y + 22));
    run(s);
    expect(s.level).toBe(2);
    expect(s.events.some((e) => e.type === "clear")).toBe(true);
    expect(s.grid.length).toBeGreaterThan(4);
  });

  it("traces the aim line with a wall bounce", () => {
    const s = newGame(7);
    const pts = trace(s, 0.4);
    expect(pts.length).toBeGreaterThanOrEqual(3);
    expect(pts.some((p) => p.x >= W - R - 1)).toBe(true);
    swap(s);
  });
});

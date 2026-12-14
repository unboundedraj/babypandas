import { describe, expect, it } from "vitest";
import {
  AREA,
  BOARD,
  GRID,
  PIECE_OPTIONS,
  cellSize,
  createPuzzle,
  dropPiece,
  edgesFor,
  elapsed,
  homeOf,
  isSolved,
  piecePath,
  placedCount,
  snapDistance,
  tabSize,
} from "./engine";

describe("grids", () => {
  it("offers 12, 35, 63 and 108 pieces with near-square cells on a 4:3 picture", () => {
    for (const n of PIECE_OPTIONS) {
      const { rows, cols } = GRID[n];
      expect(rows * cols).toBe(n);
      const { w, h } = cellSize({ rows, cols });
      expect(Math.abs(w / h - 1)).toBeLessThan(0.1);
    }
  });
});

describe("edges", () => {
  it("are flat on the border and opposite on every shared edge", () => {
    const { rows, cols } = GRID[35];
    const e = edgesFor(rows, cols, 42);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const p = e[r * cols + c];
        if (r === 0) expect(p.top).toBe(0);
        if (r === rows - 1) expect(p.bottom).toBe(0);
        if (c === 0) expect(p.left).toBe(0);
        if (c === cols - 1) expect(p.right).toBe(0);
        if (c < cols - 1) expect(p.right).toBe(-e[r * cols + c + 1].left);
        if (r < rows - 1) expect(p.bottom).toBe(-e[(r + 1) * cols + c].top);
        if (r > 0 && r < rows - 1 && c > 0 && c < cols - 1) expect([p.top, p.right, p.bottom, p.left].every((k) => k !== 0)).toBe(true);
      }
  });

  it("are the same for the same seed", () => {
    expect(edgesFor(5, 7, 9)).toEqual(edgesFor(5, 7, 9));
    expect(edgesFor(5, 7, 9)).not.toEqual(edgesFor(5, 7, 10));
  });

  it("turn into a closed SVG path", () => {
    const d = piecePath({ top: 0, right: 1, bottom: -1, left: 1 }, 57, 60, 13);
    expect(d.startsWith("M13 13")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
    expect(d.match(/C/g)?.length).toBe(6); // three knobs, two curves each
  });
});

describe("setup", () => {
  it("scatters every piece off the board and inside the play area", () => {
    for (const n of PIECE_OPTIONS) {
      const s = createPuzzle(n, 7);
      const { w, h } = cellSize(s);
      const t = tabSize(s);
      expect(s.pos).toHaveLength(n);
      for (const p of s.pos) {
        const onBoard = p.x + w > 0 && p.x < BOARD.w && p.y + h > 0 && p.y < BOARD.h;
        expect(onBoard).toBe(false);
        expect(p.x - t).toBeGreaterThanOrEqual(AREA.x0 - 0.001);
        expect(p.x + w + t).toBeLessThanOrEqual(AREA.x1 + 0.001);
        expect(p.y - t).toBeGreaterThanOrEqual(AREA.y0 - 0.001);
        expect(p.y + h + t).toBeLessThanOrEqual(AREA.y1 + 0.001);
      }
      expect(placedCount(s)).toBe(0);
    }
  });

  it("is repeatable for a seed", () => {
    expect(createPuzzle(35, 3).pos).toEqual(createPuzzle(35, 3).pos);
  });
});

describe("dropping pieces", () => {
  const s0 = createPuzzle(12, 1);

  it("snaps and locks a piece dropped near its home, crediting the player", () => {
    const home = homeOf(s0, 5);
    const near = { x: home.x + snapDistance(s0) * 0.6, y: home.y - 2 };
    const s = dropPiece(s0, 5, near, "ana", 1000);
    expect(s.pos[5]).toEqual(home);
    expect(s.placedBy[5]).toBe("ana");
    expect(s.startedAt).toBe(1000);
    expect(s.moves).toBe(1);
  });

  it("leaves a piece where it was dropped when it's not close enough", () => {
    const home = homeOf(s0, 5);
    const far = { x: home.x + snapDistance(s0) * 2, y: home.y };
    const s = dropPiece(s0, 5, far, "ana", 1000);
    expect(s.pos[5]).toEqual(far);
    expect(s.placedBy[5]).toBeNull();
  });

  it("keeps dropped pieces inside the play area", () => {
    const s = dropPiece(s0, 0, { x: -9999, y: 9999 }, "ana", 1);
    const { w, h } = cellSize(s);
    const t = tabSize(s);
    expect(s.pos[0].x).toBeGreaterThanOrEqual(AREA.x0 + t);
    expect(s.pos[0].y).toBeLessThanOrEqual(AREA.y1 - h - t);
    expect(w).toBeGreaterThan(0);
  });

  it("never moves a placed piece again, even for another player", () => {
    const placed = dropPiece(s0, 2, homeOf(s0, 2), "ana", 1);
    const after = dropPiece(placed, 2, { x: -100, y: 400 }, "ben", 2);
    expect(after).toBe(placed);
  });

  it("ignores bad piece numbers and coordinates", () => {
    expect(dropPiece(s0, 99, { x: 0, y: 0 }, "ana", 1)).toBe(s0);
    expect(dropPiece(s0, 1.5, { x: 0, y: 0 }, "ana", 1)).toBe(s0);
    expect(dropPiece(s0, 1, { x: Number.NaN, y: 0 }, "ana", 1)).toBe(s0);
  });

  it("finishes when the last piece is placed and stops the clock", () => {
    let s = s0;
    for (let i = 0; i < 12; i++) s = dropPiece(s, i, homeOf(s, i), i % 2 ? "ben" : "ana", 1000 + i * 500);
    expect(isSolved(s)).toBe(true);
    expect(s.finishedAt).toBe(1000 + 11 * 500);
    expect(elapsed(s, 999999)).toBe(11 * 500);
    expect(s.placedBy.filter((p) => p === "ana")).toHaveLength(6);
    expect(dropPiece(s, 0, { x: 0, y: 0 }, "ana", 1)).toBe(s);
  });

  it("never changes the old state", () => {
    const before = JSON.stringify(s0);
    dropPiece(s0, 3, homeOf(s0, 3), "ana", 1);
    expect(JSON.stringify(s0)).toBe(before);
  });
});

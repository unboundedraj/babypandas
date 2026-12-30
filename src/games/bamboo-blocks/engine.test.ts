import { describe, expect, it } from "vitest";
import { HIDDEN, ROWS, W, cellsOf, fits, ghostY, gravity, hardDrop, hold, move, newGame, rotate, step, type Kind, type State } from "./engine";

const run = (s: State, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) step(s);
};
/** Fills rows from the bottom, leaving the given column empty in each. */
const fillRows = (s: State, n: number, gap: number) => {
  for (let r = 0; r < n; r++) for (let x = 0; x < W; x++) if (x !== gap) s.grid[(ROWS - 1 - r) * W + x] = 6;
};
const setPiece = (s: State, kind: Kind, x: number, y: number, rot = 0) => {
  s.cur = { kind, rot, x, y };
  s.lowest = y;
};

describe("Bamboo Blocks engine", () => {
  it("deals every shape once in each bag of seven", () => {
    const s = newGame(42);
    const seen: number[] = [s.cur!.kind];
    for (let i = 0; i < 6; i++) {
      hardDrop(s);
      seen.push(s.cur!.kind);
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("rotating four times returns to the start, and the O never turns", () => {
    for (const k of [1, 3, 4, 5, 6, 7] as Kind[]) expect(cellsOf(k, 4)).toEqual(cellsOf(k, 0));
    const s = newGame(1);
    setPiece(s, 2, 4, 5);
    expect(rotate(s, 1)).toBe(false);
  });

  it("moves stop at the walls", () => {
    const s = newGame(3);
    for (let i = 0; i < 12; i++) move(s, -1);
    expect(fits(s, { ...s.cur!, x: s.cur!.x - 1 })).toBe(false);
    for (let i = 0; i < 12; i++) move(s, 1);
    expect(fits(s, { ...s.cur!, x: s.cur!.x + 1 })).toBe(false);
  });

  it("kicks an I off the wall when it turns", () => {
    const s = newGame(5);
    setPiece(s, 1, 0, 10, 1); // upright against the left wall
    while (move(s, -1));
    expect(rotate(s, 1)).toBe(true);
    expect(fits(s, s.cur!)).toBe(true);
  });

  it("hard drop lands on the ghost and scores two a row", () => {
    const s = newGame(7);
    const g = ghostY(s);
    const d = g - s.cur!.y;
    hardDrop(s);
    expect(s.score).toBe(d * 2);
    expect(s.grid.filter(Boolean).length).toBe(4);
    expect(s.pieces).toBe(1);
  });

  it("gravity brings a shape down and it locks after the delay", () => {
    const s = newGame(9);
    const y0 = s.cur!.y;
    run(s, gravity(1) * 3 + 0.05);
    expect(s.cur!.y).toBeGreaterThan(y0);
    run(s, 40);
    expect(s.pieces).toBeGreaterThan(0);
  });

  it("clearing four rows with an I scores 800 and lowers the stack", () => {
    const s = newGame(11);
    fillRows(s, 4, 9);
    setPiece(s, 1, 7, 5, 1); // upright I in column 9
    hardDrop(s);
    const clear = s.events.find((e) => e.type === "clear");
    expect(clear && clear.type === "clear" && clear.rows.length).toBe(4);
    run(s, 0.4);
    expect(s.lines).toBe(4);
    expect(s.grid.filter(Boolean).length).toBe(0);
    expect(s.tetrises).toBe(1);
    // 800 for the four rows, plus the drop and a clear of the whole well.
    expect(s.score).toBeGreaterThanOrEqual(800 + 2000);
  });

  it("a single row scores 100 times the level", () => {
    const s = newGame(13);
    fillRows(s, 1, 0);
    s.grid[(ROWS - 2) * W + 5] = 6; // keep the well from emptying
    setPiece(s, 1, -2, 5, 1); // upright I in column 0
    const before = s.score;
    hardDrop(s);
    const c = s.events.find((e) => e.type === "clear");
    expect(c && c.type === "clear" ? c.points : 0).toBe(100);
    expect(s.score - before).toBeGreaterThan(100);
  });

  it("ten rows raise the level and the speed", () => {
    const s = newGame(17);
    for (let i = 0; i < 10; i++) {
      s.events = [];
      fillRows(s, 1, 0);
      s.grid[(ROWS - 2) * W + 5] = 6;
      setPiece(s, 1, -2, 5, 1);
      hardDrop(s);
      run(s, 0.4);
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < W; x++) s.grid[y * W + x] = 0;
    }
    expect(s.lines).toBe(10);
    expect(s.level).toBe(2);
    expect(gravity(2)).toBeLessThan(gravity(1));
  });

  it("hold swaps once per drop", () => {
    const s = newGame(19);
    const first = s.cur!.kind;
    hold(s);
    expect(s.hold).toBe(first);
    const second = s.cur!.kind;
    hold(s);
    expect(s.cur!.kind).toBe(second);
    hardDrop(s);
    hold(s);
    expect(s.cur!.kind).toBe(first);
  });

  it("a T-spin double is recognised", () => {
    const s = newGame(23);
    const b = ROWS - 1;
    // Bottom row open at 4, the row above open at 3 to 5, an overhang over 3.
    for (let x = 0; x < W; x++) s.grid[b * W + x] = x === 4 ? 0 : 6;
    for (let x = 0; x < W; x++) s.grid[(b - 1) * W + x] = x >= 3 && x <= 5 ? 0 : 6;
    s.grid[(b - 2) * W + 3] = 6; // overhang so the T has to turn in
    // T pointing down, placed just above, then turned into the slot.
    setPiece(s, 3, 3, b - 2, 2);
    s.lastRotate = true;
    hardDrop(s);
    const c = s.events.find((e) => e.type === "clear");
    expect(c && c.type === "clear" && c.tspin).toBe(true);
    expect(c && c.type === "clear" ? c.rows.length : 0).toBe(2);
  });

  it("the game ends when the stack reaches the top", () => {
    const s = newGame(29);
    for (let i = 0; i < 200 && !s.over; i++) hardDrop(s);
    expect(s.over).toBe(true);
    expect(s.events.some((e) => e.type === "over")).toBe(true);
    // Nothing moves after the end.
    const g = s.grid.join();
    step(s);
    hardDrop(s);
    expect(s.grid.join()).toBe(g);
  });

  it("is deterministic for a seed", () => {
    const play = () => {
      const s = newGame(31);
      for (let i = 0; i < 30 && !s.over; i++) {
        move(s, (i % 5) - 2);
        rotate(s, i % 2 ? 1 : -1);
        hardDrop(s);
        run(s, 0.35);
      }
      return s.grid.join() + s.score;
    };
    expect(play()).toBe(play());
  });

  it("new shapes appear inside the well", () => {
    const s = newGame(37);
    for (const [, y] of cellsOf(s.cur!.kind, 0).map(([x, y]) => [x, y + s.cur!.y])) expect(y).toBeGreaterThanOrEqual(HIDDEN - 1);
  });
});

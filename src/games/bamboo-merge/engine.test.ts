import { describe, expect, it } from "vitest";
import { GOAL, SIZE, canMove, move, newGame, pointsFor, type Game, type Tile } from "./engine";

const board = (rows: number[][], extra: Partial<Game> = {}): Game => {
  const tiles: Tile[] = [];
  let id = 1;
  rows.forEach((row, r) => row.forEach((level, c) => level && tiles.push({ id: id++, level, r, c })));
  return { tiles, score: 0, top: Math.max(1, ...tiles.map((t) => t.level)), moves: 0, seed: 5, nextId: id, over: false, won: false, ...extra };
};
const levels = (g: Game, ignoreFresh = true) => {
  const rows = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  for (const t of g.tiles) if (!(ignoreFresh && t.fresh)) rows[t.r][t.c] = t.level;
  return rows;
};

describe("Bamboo Merge", () => {
  it("starts with two seeds or sprouts", () => {
    const g = newGame(1);
    expect(g.tiles).toHaveLength(2);
    for (const t of g.tiles) expect([1, 2]).toContain(t.level);
    expect(newGame(1)).toEqual(newGame(1));
  });

  it("slides and merges each pair once, from the side it moves towards", () => {
    const g = board([
      [1, 1, 1, 1],
      [2, 0, 2, 0],
      [1, 1, 2, 0],
      [0, 0, 0, 3],
    ]);
    const r = move(g, "left");
    expect(r.moved).toBe(true);
    expect(levels(r.game)).toEqual([
      [2, 2, 0, 0],
      [3, 0, 0, 0],
      [2, 2, 0, 0],
      [3, 0, 0, 0],
    ]);
    expect(r.gained).toBe(pointsFor(2) * 3 + pointsFor(3));
    expect(r.game.score).toBe(r.gained);
    expect(r.gone).toHaveLength(8);
    // A new tile appears after a real move.
    expect(r.game.tiles.filter((t) => t.fresh)).toHaveLength(1);
  });

  it("moves right and down the same way", () => {
    const g = board([
      [1, 1, 2, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [1, 0, 0, 0],
    ]);
    expect(levels(move(g, "right").game)[0]).toEqual([0, 0, 2, 2]);
    const down = levels(move(g, "down").game);
    expect(down[3]).toEqual([2, 1, 2, 0]);
  });

  it("does nothing (and adds nothing) when nothing can slide that way", () => {
    const g = board([
      [1, 2, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ]);
    const r = move(g, "left");
    expect(r.moved).toBe(false);
    expect(r.game).toBe(g);
  });

  it("never changes the old game", () => {
    const g = board([[1, 1, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    const before = JSON.stringify(g);
    move(g, "left");
    expect(JSON.stringify(g)).toBe(before);
  });

  it("ends when the tray is full and nothing can merge", () => {
    const full = board([
      [1, 2, 1, 2],
      [2, 1, 2, 1],
      [1, 2, 1, 2],
      [2, 1, 2, 1],
    ]);
    expect(canMove(full.tiles)).toBe(false);
    const almost = board([
      [1, 2, 1, 2],
      [2, 1, 2, 1],
      [1, 2, 1, 2],
      [2, 1, 2, 2],
    ]);
    expect(canMove(almost.tiles)).toBe(true);
  });

  it("marks the giant panda as a win and lets the game go on", () => {
    const g = board([[GOAL - 1, GOAL - 1, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    const r = move(g, "left");
    expect(r.game.won).toBe(true);
    expect(r.game.top).toBe(GOAL);
    expect(r.game.over).toBe(false);
  });

  it("plays a long random game without breaking the rules", () => {
    let g = newGame(99);
    const dirs = ["up", "left", "down", "right"] as const;
    for (let i = 0; i < 3000 && !g.over; i++) {
      const r = move(g, dirs[(i * 7 + (i >> 3)) % 4]);
      g = r.game;
      const spots = new Set(g.tiles.map((t) => t.r * SIZE + t.c));
      expect(spots.size).toBe(g.tiles.length);
      expect(new Set(g.tiles.map((t) => t.id)).size).toBe(g.tiles.length);
    }
    expect(g.score).toBeGreaterThan(0);
  });
});

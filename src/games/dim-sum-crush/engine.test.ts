import { describe, expect, it } from "vitest";
import { LEVELS, SIZE, hasMove, idx, newGame, runs, starsFor, swap, type Board, type Game, type Special } from "./engine";

let id = 1000;
/** A board from rows of kind numbers (letters r/c/b/x mark row/col/bomb/rainbow specials of kind 0). */
const boardOf = (rows: string[]): Board =>
  rows.flatMap((row) =>
    [...row].map((ch) => {
      const sp: Special = ch === "r" ? "row" : ch === "c" ? "col" : ch === "b" ? "bomb" : ch === "x" ? "rainbow" : "none";
      return { id: id++, kind: ch === "x" ? -1 : sp !== "none" ? 0 : Number(ch), special: sp };
    }),
  );
const game = (rows: string[], level = 1): Game => ({ ...newGame(level, 1), board: boardOf(rows) });
const BASE = ["12341234", "23412341", "34123412", "41234123", "12341234", "23412341", "34123412", "41234123"];

describe("Dim Sum Crush", () => {
  it("deals a board with no matches but at least one move", () => {
    for (let s = 1; s < 30; s++) {
      const g = newGame(1 + (s % 15), s);
      expect(g.board).toHaveLength(SIZE * SIZE);
      expect(runs(g.board)).toHaveLength(0);
      expect(hasMove(g.board)).toBe(true);
    }
    expect(newGame(3, 9).board.map((t) => t?.kind)).toEqual(newGame(3, 9).board.map((t) => t?.kind));
  });

  it("finds runs of three or more", () => {
    const r = runs(boardOf(["00012341", ...BASE.slice(1)]));
    expect(r.some((x) => x.dir === "h" && x.cells.length === 3)).toBe(true);
  });

  it("rejects a swap that makes no match, and swaps that aren't next to each other", () => {
    const g = game(BASE);
    expect(swap(g, 0, 1).ok).toBe(false);
    expect(swap(g, 0, 9).ok).toBe(false);
    expect(swap(g, 0, 1).game).toBe(g);
  });

  it("a match clears, scores, refills and uses a move", () => {
    const g = game(["00110234", "22202341", ...BASE.slice(2)]);
    const r = swap(g, idx(0, 3), idx(1, 3));
    expect(r.ok).toBe(true);
    expect(r.frames[0].cleared.length).toBeGreaterThanOrEqual(3);
    expect(r.game.score).toBeGreaterThan(0);
    expect(r.game.moves).toBe(LEVELS[0].moves - 1);
    expect(r.game.board.every((t) => t !== null)).toBe(true);
    expect(runs(r.game.board)).toHaveLength(0);
  });

  it("four in a row makes a striped piece, five a rainbow", () => {
    const r4 = swap(game(["00021234", "13202341", ...BASE.slice(2)]), idx(0, 3), idx(1, 3));
    expect(r4.frames[0].made.some((m) => m.tile.special === "col" || m.tile.special === "row")).toBe(true);
    const r5 = swap(game(["00100234", "22022341", ...BASE.slice(2)]), idx(0, 2), idx(1, 2));
    expect(r5.frames[0].made.some((m) => m.tile.special === "rainbow")).toBe(true);
  });

  it("a striped piece in a match clears its whole line", () => {
    const g = game(["r0011234", "13202341", ...BASE.slice(2)]);
    const r = swap(g, idx(0, 3), idx(1, 3));
    expect(r.frames[0].cleared.length).toBeGreaterThanOrEqual(SIZE);
  });

  it("a rainbow swapped with a tile clears every tile of that kind", () => {
    const g = game(BASE);
    g.board[0] = { id: 2, kind: -1, special: "rainbow" };
    const kind = g.board[1]!.kind;
    const count = g.board.filter((t) => t?.kind === kind).length;
    const r = swap(g, 0, 1);
    expect(r.ok).toBe(true);
    expect(r.frames[0].cleared.length).toBeGreaterThanOrEqual(count);
  });

  it("wins or loses when the moves run out, with stars by score", () => {
    const rows = ["00110234", "22202341", ...BASE.slice(2)];
    expect(swap({ ...game(rows), moves: 1 }, idx(0, 3), idx(1, 3)).game.phase).toBe("lost");
    expect(swap({ ...game(rows), moves: 1, score: LEVELS[0].target }, idx(0, 3), idx(1, 3)).game.phase).toBe("won");
    expect(starsFor(1, LEVELS[0].target * 2)).toBe(3);
    expect(starsFor(1, LEVELS[0].target - 1)).toBe(0);
  });

  it("random play never breaks the board", () => {
    let g = newGame(6, 42);
    for (let k = 0; k < 400 && g.phase === "play"; k++) {
      const a = Math.floor((k * 37) % 64);
      const b = a % SIZE < SIZE - 1 ? a + 1 : a + SIZE < 64 ? a + SIZE : a - 1;
      const r = swap({ ...g, moves: 99 }, a, b);
      if (r.ok) g = { ...r.game, moves: 99 };
      expect(g.board.every((t) => t !== null)).toBe(true);
      expect(runs(g.board)).toHaveLength(0);
      expect(new Set(g.board.map((t) => t!.id)).size).toBe(64);
    }
  });
});

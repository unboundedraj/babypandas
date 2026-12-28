import { describe, expect, it } from "vitest";
import type { BotLevel, Player } from "../types";
import { bowlBot } from "./bot";
import { FRAMES, bowlEngine as engine, frames, position, type BowlState } from "./engine";
import { rack, roll, type Roll } from "./physics";

const players = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, color: "player-1" }));
const start = (n = 1) => engine.setup(players(n), { firstSeat: 0 });
const STRIKE: Roll = { x: 6, dx: 0, dy: 1, power: 0.85, hook: 0 };
const GUTTER: Roll = { x: 40, dx: 0.3, dy: 1, power: 0.6, hook: 0 };

describe("scoring", () => {
  it("adds up open frames, spares and strikes", () => {
    expect(frames([3, 4, 5, 2]).total).toBe(14);
    expect(frames([7, 3, 4, 0]).scores).toEqual([14, 18]);
    expect(frames([10, 3, 4]).scores).toEqual([17, 24]);
    expect(frames([10, 10]).scores).toEqual([null, null]);
    expect(frames(Array(12).fill(10))).toMatchObject({ total: 300, done: true });
    expect(frames(Array(21).fill(5)).total).toBe(150);
    expect(frames(Array(20).fill(0))).toMatchObject({ total: 0, done: true });
    expect(frames([10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1])).toMatchObject({ total: 167, done: true });
  });

  it("writes the usual marks, including the tenth frame", () => {
    expect(frames([10, 7, 3, 0, 5]).marks.slice(0, 3)).toEqual([["X"], ["7", "/"], ["-", "5"]]);
    expect(frames([...Array(18).fill(0), 10, 10, 10]).marks[9]).toEqual(["X", "X", "X"]);
    expect(frames([...Array(18).fill(0), 9, 1, 10]).marks[9]).toEqual(["9", "/", "X"]);
    expect(frames([...Array(18).fill(0), 10, 7, 3]).marks[9]).toEqual(["X", "7", "/"]);
  });

  it("knows the frame and ball", () => {
    expect(position([])).toEqual({ frame: 0, ball: 0 });
    expect(position([10])).toEqual({ frame: 1, ball: 0 });
    expect(position([3])).toEqual({ frame: 0, ball: 1 });
    expect(position([...Array(18).fill(0), 10])).toEqual({ frame: 9, ball: 1 });
  });
});

describe("physics", () => {
  it("is the same every time, and the pocket gets a strike", () => {
    const a = roll(rack(), STRIKE);
    expect(roll(rack(), STRIKE)).toEqual(a);
    expect(a.knocked).toHaveLength(10);
  });

  it("sends a wide ball into the gutter, where it hits nothing", () => {
    const r = roll(rack(), GUTTER);
    expect(r.gutter).toBe(true);
    expect(r.knocked).toEqual([]);
  });

  it("curves the ball the way it's spun", () => {
    const left = roll([], { x: 0, dx: 0, dy: 1, power: 0.8, hook: -1 }, 5).frames!.at(-1)!;
    const right = roll([], { x: 0, dx: 0, dy: 1, power: 0.8, hook: 1 }, 5).frames!;
    const lastRight = [...right].reverse().find((f) => !Number.isNaN(f[0]))!;
    const lastLeft = [...roll([], { x: 0, dx: 0, dy: 1, power: 0.8, hook: -1 }, 5).frames!].reverse().find((f) => !Number.isNaN(f[0]))!;
    expect(lastRight[0]).toBeGreaterThan(5);
    expect(lastLeft[0]).toBeLessThan(-5);
    expect(left).toBeDefined();
  });
});

describe("rules", () => {
  it("refuses bad rolls", () => {
    const s = start(2);
    expect(engine.isValidMove(s, STRIKE, "p1")).toBe(true);
    expect(engine.isValidMove(s, STRIKE, "p2")).toBe(false);
    expect(engine.isValidMove(s, { ...STRIKE, x: 99 }, "p1")).toBe(false);
    expect(engine.isValidMove(s, { ...STRIKE, dy: -1 }, "p1")).toBe(false);
    expect(engine.isValidMove(s, { ...STRIKE, hook: Number.NaN }, "p1")).toBe(false);
    expect(engine.isValidMove(s, null as unknown as Roll, "p1")).toBe(false);
  });

  it("leaves the standing pins for the second ball, then passes the turn", () => {
    let s = start(2);
    const copy = JSON.stringify(s);
    s = engine.applyMove(s, { x: 15, dx: 0, dy: 1, power: 0.85, hook: 0 }, "p1");
    expect(JSON.stringify(start(2)).length).toBe(copy.length);
    expect(s.pins.length).toBe(10 - s.rolls[0][0]);
    expect(engine.currentPlayer(s)).toBe("p1");
    s = engine.applyMove(s, GUTTER, "p1");
    expect(engine.currentPlayer(s)).toBe("p2");
    expect(s.pins).toHaveLength(10);
  });

  it("moves on after a strike, and marks it", () => {
    const s = engine.applyMove(start(2), STRIKE, "p1");
    expect(s.last!.mark).toBe("strike");
    expect(engine.currentPlayer(s)).toBe("p2");
  });

  it("plays a perfect solo game of 300, with three balls in the tenth", () => {
    let s = start(1);
    let n = 0;
    while (!s.over) {
      s = engine.applyMove(s, STRIKE, "p1");
      n++;
    }
    expect(n).toBe(12);
    expect(frames(s.rolls[0]).total).toBe(300);
    expect(engine.getResult(s)).toEqual({ status: "win", winners: ["p1"] });
  });

  it("ends after ten frames each, the highest total winning, and a tie is a draw", () => {
    let s = start(2);
    let guard = 0;
    while (!s.over && guard++ < 100) s = engine.applyMove(s, GUTTER, engine.currentPlayer(s)!);
    expect(s.rolls.every((r) => r.length === FRAMES * 2)).toBe(true);
    expect(engine.getResult(s)).toEqual({ status: "draw" });
    expect(engine.applyMove(s, STRIKE, "p1")).toBe(s);
  });
});

describe("bot", () => {
  it("bowls legal rolls, and hard outscores easy", () => {
    const game = (level: BotLevel) => {
      let s: BowlState = start(1);
      while (!s.over) {
        const m = bowlBot(s, "p1", level);
        expect(engine.isValidMove(s, m, "p1")).toBe(true);
        s = engine.applyMove(s, m, "p1");
      }
      return frames(s.rolls[0]).total;
    };
    const hard = [game("hard"), game("hard"), game("hard")];
    const easy = [game("easy"), game("easy"), game("easy")];
    if (process.env.BOT_LOG) process.stdout.write(`hard ${hard} easy ${easy}\n`);
    expect(hard.reduce((a, b) => a + b)).toBeGreaterThan(easy.reduce((a, b) => a + b));
  }, 60_000);
});

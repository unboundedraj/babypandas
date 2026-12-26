import { describe, expect, it } from "vitest";
import type { BotLevel, Player } from "../types";
import { ludoBot } from "./bot";
import { HOME, ludoEngine as engine, movable, squareOf, target, type LudoMove, type LudoState } from "./engine";

const players = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, color: "player-1" }));
const start = (n = 2) => engine.setup(players(n), { firstSeat: 0 });
/** Set the next die roll by finding a seed that gives it. */
function withRoll(s: LudoState, die: number): LudoState {
  for (let seed = 1; seed < 10_000; seed++) {
    const r = engine.applyMove({ ...s, seed, phase: "roll" }, { type: "roll" }, s.players[s.turn]);
    if (r.die === die) return { ...s, seed };
  }
  throw new Error("no seed");
}
const roll = (s: LudoState, die: number) => engine.applyMove(withRoll(s, die), { type: "roll" }, s.players[s.turn]);
const move = (s: LudoState, token: number) => engine.applyMove(s, { type: "move", token }, s.players[s.turn]);

describe("ludo", () => {
  it("sits two players in opposite corners", () => {
    expect(start(2).corner).toEqual([0, 2]);
    expect(start(4).corner).toEqual([0, 1, 2, 3]);
    expect(start(3).tokens.every((t) => t.every((p) => p === -1))).toBe(true);
  });

  it("needs a 6 to leave base; with nothing to move the turn passes", () => {
    const s = roll(start(), 3);
    expect(s.last).toMatchObject({ kind: "roll", die: 3, stuck: true });
    expect(engine.currentPlayer(s)).toBe("p2");
    const six = roll(start(), 6);
    expect(six.phase).toBe("move");
    expect(movable(six, 0, 6)).toEqual([0, 1, 2, 3]);
    const out = move(six, 2);
    expect(out.tokens[0][2]).toBe(0);
    expect(engine.currentPlayer(out)).toBe("p1");
  });

  it("refuses moves out of turn, before rolling and for tokens that can't move", () => {
    const s = start();
    expect(engine.isValidMove(s, { type: "move", token: 0 }, "p1")).toBe(false);
    expect(engine.isValidMove(s, { type: "roll" }, "p2")).toBe(false);
    const r = roll({ ...s, tokens: [[5, -1, -1, -1], [-1, -1, -1, -1]] }, 4);
    expect(engine.isValidMove(r, { type: "move", token: 1 }, "p1")).toBe(false);
    expect(engine.isValidMove(r, { type: "move", token: 0 }, "p1")).toBe(true);
    expect(engine.isValidMove(r, null as unknown as LudoMove, "p1")).toBe(false);
  });

  it("knocks a rival home and rolls again, but not on a safe square", () => {
    // Ben's start is track square 26; Ana's token 4 short of square 30.
    const base: LudoState = { ...start(), tokens: [[26, -1, -1, -1], [4, -1, -1, -1]] };
    expect(squareOf(base, 1, 4)).toBe(30);
    const hit = move(roll(base, 4), 0);
    expect(hit.tokens[1][0]).toBe(-1);
    expect(hit.last).toMatchObject({ kind: "move", captured: [{ seat: 1, token: 0 }] });
    expect(engine.currentPlayer(hit)).toBe("p1");
    // Square 34 is a star.
    const safe: LudoState = { ...start(), tokens: [[30, -1, -1, -1], [8, -1, -1, -1]] };
    expect(squareOf(safe, 1, 8)).toBe(34);
    const miss = move(roll(safe, 4), 0);
    expect(miss.tokens[1][0]).toBe(8);
    expect(engine.currentPlayer(miss)).toBe("p2");
  });

  it("needs the exact roll for the centre, and getting home gives another roll", () => {
    expect(target(53, 4)).toBeNull();
    expect(target(53, 3)).toBe(HOME);
    const s: LudoState = { ...start(), tokens: [[53, HOME, HOME, -1], [-1, -1, -1, -1]] };
    const r = roll(s, 3);
    const after = move(r, 0);
    expect(after.tokens[0][0]).toBe(HOME);
    expect(engine.currentPlayer(after)).toBe("p1");
  });

  it("loses the turn on a third 6 in a row", () => {
    let s: LudoState = { ...start(), tokens: [[10, -1, -1, -1], [-1, -1, -1, -1]] };
    s = move(roll(s, 6), 0);
    s = move(roll(s, 6), 0);
    const third = roll(s, 6);
    expect(third.last).toMatchObject({ threeSixes: true });
    expect(third.tokens[0][0]).toBe(22);
    expect(engine.currentPlayer(third)).toBe("p2");
  });

  it("wins with all four tokens home, without changing the old state", () => {
    const s: LudoState = { ...start(), tokens: [[HOME, HOME, HOME, 54], [-1, -1, -1, -1]] };
    const r = roll(s, 2);
    const copy = JSON.stringify(r);
    const won = move(r, 3);
    expect(JSON.stringify(r)).toBe(copy);
    expect(engine.getResult(won)).toEqual({ status: "win", winners: ["p1"] });
    expect(engine.currentPlayer(won)).toBeNull();
  });

  it("hides the dice seed online", () => {
    expect(engine.viewFor!(start(), "p1").seed).toBe(0);
  });

  it("plays whole bot games to the end, and hard beats easy more often than not", () => {
    const play = (levels: BotLevel[], first: number) => {
      let s = engine.setup(players(levels.length), { firstSeat: first });
      for (let i = 0; i < 5000 && s.winner === null; i++) {
        const id = engine.currentPlayer(s)!;
        const m = ludoBot(s, id, levels[s.turn]);
        expect(engine.isValidMove(s, m, id)).toBe(true);
        s = engine.applyMove(s, m, id);
      }
      return s.winner;
    };
    const results = Array.from({ length: 60 }, (_, i) => play(["hard", "easy"], i % 2));
    expect(results.every((w) => w !== null)).toBe(true);
    expect(results.filter((w) => w === 0).length).toBeGreaterThanOrEqual(34);
    expect(play(["medium", "easy", "hard", "easy"], 0)).not.toBeNull();
  });
});

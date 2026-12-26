import { describe, expect, it } from "vitest";
import type { Player } from "../types";
import { LADDERS, LAST, SNAKES, snlEngine as engine, type SnlState } from "./engine";

const players = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, color: "player-1" }));
const start = (n = 2) => engine.setup(players(n), { firstSeat: 0 });
function roll(s: SnlState, die: number): SnlState {
  for (let seed = 1; seed < 10_000; seed++) {
    const r = engine.applyMove({ ...s, seed }, { type: "roll" }, s.players[s.turn]);
    if (r.last!.die === die) return r;
  }
  throw new Error("no seed");
}

describe("snakes and ladders", () => {
  it("has ladders going up and snakes going down, none starting where another ends", () => {
    for (const [a, b] of Object.entries(LADDERS)) expect(b).toBeGreaterThan(Number(a));
    for (const [a, b] of Object.entries(SNAKES)) expect(b).toBeLessThan(Number(a));
    const starts = [...Object.keys(LADDERS), ...Object.keys(SNAKES)].map(Number);
    const ends = [...Object.values(LADDERS), ...Object.values(SNAKES)];
    expect(starts.some((s) => ends.includes(s))).toBe(false);
    expect(starts).not.toContain(LAST);
  });

  it("moves by the roll and passes the turn, without changing the old state", () => {
    const s = start();
    const copy = JSON.stringify(s);
    const r = roll(s, 2);
    expect(JSON.stringify(s)).toBe(copy);
    expect(r.at).toEqual([2, 0]);
    expect(engine.currentPlayer(r)).toBe("p2");
    expect(engine.isValidMove(r, { type: "roll" }, "p1")).toBe(false);
  });

  it("climbs ladders and slides down snakes", () => {
    const up = roll({ ...start(), at: [1, 0] }, 3);
    expect(up.last).toMatchObject({ landed: 4, to: 25, via: "ladder" });
    const down = roll({ ...start(), at: [23, 0] }, 4);
    expect(down.last).toMatchObject({ landed: 27, to: 5, via: "snake" });
  });

  it("rolls again on a 6, but not after a third 6", () => {
    let s = roll(start(), 6);
    expect(engine.currentPlayer(s)).toBe("p1");
    s = roll(s, 6);
    expect(engine.currentPlayer(s)).toBe("p1");
    s = roll(s, 6);
    expect(s.at[0]).toBe(18);
    expect(engine.currentPlayer(s)).toBe("p2");
  });

  it("needs the exact roll to land on 100", () => {
    const stay = roll({ ...start(), at: [97, 0] }, 5);
    expect(stay.at[0]).toBe(97);
    expect(stay.last!.over).toBe(true);
    const win = roll({ ...start(), at: [97, 0] }, 3);
    expect(engine.getResult(win)).toEqual({ status: "win", winners: ["p1"] });
    expect(engine.currentPlayer(win)).toBeNull();
  });

  it("hides the dice seed online, and every game ends", () => {
    expect(engine.viewFor!(start(), "p1").seed).toBe(0);
    for (let g = 0; g < 30; g++) {
      let s = engine.setup(players(2 + (g % 3)), { firstSeat: 0 });
      for (let i = 0; i < 3000 && s.winner === null; i++) s = engine.applyMove(s, { type: "roll" }, s.players[s.turn]);
      expect(s.winner).not.toBeNull();
    }
  });
});

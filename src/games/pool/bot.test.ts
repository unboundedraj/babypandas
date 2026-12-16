import { describe, expect, it } from "vitest";
import type { BotLevel, Player } from "../types";
import { poolBot } from "./bot";
import { poolEngine as E, type PoolState } from "./engine";

const players: Player[] = [
  { id: "a", name: "A", color: "player-1", isBot: true },
  { id: "b", name: "B", color: "player-2", isBot: true },
];

function play(levels: [BotLevel, BotLevel], first: 0 | 1) {
  let s: PoolState = E.setup(players, { firstSeat: first });
  let slowest = 0;
  for (let i = 0; i < 200 && s.winner === null; i++) {
    const by = E.currentPlayer(s)!;
    const t = performance.now();
    const m = poolBot(s, by, levels[s.turn]);
    slowest = Math.max(slowest, performance.now() - t);
    expect(E.isValidMove(s, m, by)).toBe(true);
    s = E.applyMove(s, m, by);
  }
  return { s, slowest };
}

describe("pool bot", () => {
  it("always makes a legal move and finishes games; hard beats easy", () => {
    let hardWins = 0;
    let slowest = 0;
    const games = 8;
    for (let g = 0; g < games; g++) {
      const r = play(["hard", "easy"], (g % 2) as 0 | 1);
      expect(r.s.winner).not.toBeNull();
      if (r.s.winner === 0) hardWins++;
      slowest = Math.max(slowest, r.slowest);
    }
    console.log("hard won", hardWins, "of", games, "slowest move ms", slowest.toFixed(0));
    expect(hardWins).toBeGreaterThanOrEqual(5);
  }, 120_000);
});

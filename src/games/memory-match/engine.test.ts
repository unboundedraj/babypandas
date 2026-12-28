import { describe, expect, it } from "vitest";
import type { Player } from "../types";
import { memoryBot } from "./bot";
import { HIDDEN, SIZES, deal, finished, isUp, memoryEngine as E, type MemoryState } from "./engine";

const P = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: `player-${i + 1}` }));
/** Setup with a fixed seed (an option only tests pass). */
const setupWith = (players: Player[], options?: Record<string, unknown>) => E.setup(players, options as never);
const two = () => setupWith(P(2), { seed: 7 });
/** Two cards with different faces, and the two cards of one pair. */
function cardsOf(s: MemoryState) {
  const a = 0;
  const pair = s.cards.findIndex((c, i) => i !== a && c.face === s.cards[a].face);
  const other = s.cards.findIndex((c) => c.face !== s.cards[a].face);
  return { a, pair, other };
}

describe("memory match engine", () => {
  it("deals pairs of each size, shuffled from the seed", () => {
    for (const [id, pairs] of Object.entries(SIZES)) {
      const s = setupWith(P(2), { variant: id, seed: 1 });
      expect(s.cards.length).toBe(pairs * 2);
      const counts = new Map<number, number>();
      for (const c of s.cards) counts.set(c.face, (counts.get(c.face) ?? 0) + 1);
      expect([...counts.values()].every((n) => n === 2)).toBe(true);
    }
    expect(deal(12, 5).faces).toEqual(deal(12, 5).faces);
    expect(deal(12, 5).faces).not.toEqual(deal(12, 6).faces);
    expect(setupWith(P(2)).size).toBe("classic");
  });

  it("a pair scores and the same player goes again", () => {
    let s = two();
    const { a, pair } = cardsOf(s);
    s = E.applyMove(s, { card: a }, "p0");
    expect(E.currentPlayer(s)).toBe("p0");
    s = E.applyMove(s, { card: pair }, "p0");
    expect(s.pairs).toEqual([1, 0]);
    expect(s.cards[a].by).toBe(0);
    expect(E.currentPlayer(s)).toBe("p0");
    expect(s.lastPair).toBe(true);
  });

  it("a miss shows both cards, then passes the turn; they turn back on the next pick", () => {
    let s = two();
    const { a, other } = cardsOf(s);
    s = E.applyMove(s, { card: a }, "p0");
    s = E.applyMove(s, { card: other }, "p0");
    expect(E.currentPlayer(s)).toBe("p1");
    expect(isUp(s, a) && isUp(s, other)).toBe(true);
    expect(s.revealed?.cards).toEqual([a, other]);
    const next = s.cards.findIndex((c, i) => i !== a && i !== other && c.by === null);
    s = E.applyMove(s, { card: next }, "p1");
    expect(isUp(s, a) || isUp(s, other)).toBe(false);
    expect(s.turns).toEqual([1, 0]);
  });

  it("refuses the wrong player, matched cards and the same card twice", () => {
    let s = two();
    const { a, pair } = cardsOf(s);
    expect(E.isValidMove(s, { card: a }, "p1")).toBe(false);
    expect(E.isValidMove(s, { card: 99 }, "p0")).toBe(false);
    s = E.applyMove(s, { card: a }, "p0");
    expect(E.isValidMove(s, { card: a }, "p0")).toBe(false);
    s = E.applyMove(s, { card: pair }, "p0");
    expect(E.isValidMove(s, { card: pair }, "p0")).toBe(false);
  });

  it("most pairs wins; ties share; an all-way tie is a draw; solo always wins", () => {
    const s = two();
    const done = (pairs: number[]): MemoryState => ({ ...s, cards: s.cards.map((c) => ({ ...c, by: 0 })), pairs });
    expect(E.getResult(done([7, 5]))).toEqual({ status: "win", winners: ["p0"] });
    expect(E.getResult(done([6, 6]))).toEqual({ status: "draw" });
    const three = setupWith(P(3), { seed: 2 });
    expect(E.getResult({ ...three, cards: three.cards.map((c) => ({ ...c, by: 0 })), pairs: [5, 5, 2] })).toEqual({ status: "win", winners: ["p0", "p1"] });
    const solo = setupWith(P(1), { seed: 3 });
    expect(E.getResult({ ...solo, cards: solo.cards.map((c) => ({ ...c, by: 0 })), pairs: [12] })).toEqual({ status: "win", winners: ["p0"] });
  });

  it("views never show a face-down card's picture, or the seed", () => {
    let s = two();
    const { a } = cardsOf(s);
    s = E.applyMove(s, { card: a }, "p0");
    const v = E.viewFor!(s, "p1");
    expect(v.seed).toBe(0);
    expect(v.cards[a].face).toBe(s.cards[a].face);
    expect(v.cards.filter((c) => c.face === HIDDEN).length).toBe(s.cards.length - 1);
  });

  it("the bot plays whole games; Hard beats Easy most of the time", () => {
    let hardWins = 0;
    for (let g = 0; g < 40; g++) {
      let s = setupWith(P(2), { seed: 100 + g, firstSeat: g % 2 });
      let guard = 0;
      while (!finished(s) && guard++ < 2000) {
        const by = E.currentPlayer(s)!;
        const m = memoryBot(s, by, by === "p0" ? "hard" : "easy");
        expect(E.isValidMove(s, m, by)).toBe(true);
        s = E.applyMove(s, m, by);
      }
      expect(finished(s)).toBe(true);
      if (s.pairs[0] > s.pairs[1]) hardWins++;
    }
    expect(hardWins).toBeGreaterThan(28);
  });

  it("the bot takes a remembered pair", () => {
    let s = two();
    const { a, pair, other } = cardsOf(s);
    // p0 shows a and other (a miss); p1 shows pair then... p1 should take a.
    s = E.applyMove(s, { card: a }, "p0");
    s = E.applyMove(s, { card: other }, "p0");
    s = E.applyMove(s, { card: pair }, "p1");
    expect(memoryBot(s, "p1", "hard", () => 0)).toEqual({ card: a });
  });
});

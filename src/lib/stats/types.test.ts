import { describe, expect, it } from "vitest";
import { opponents, outcomeFor, parseGameRecord, summarize, winRate, type GameRecord } from "./types";

const rec = (over: Partial<GameRecord> = {}): GameRecord => ({
  id: "abcdef12",
  slug: "tic-tac-toe",
  mode: "bot",
  playedAt: 1,
  players: [{ name: "Ana" }, { name: "Bot", bot: "hard" }],
  me: 0,
  result: { status: "win", winners: [0] },
  ...over,
});

describe("parseGameRecord", () => {
  it("accepts a valid record", () => {
    expect(parseGameRecord(rec())).toEqual(rec());
  });
  it("rejects bad ids, modes, seats and results", () => {
    expect(parseGameRecord({ ...rec(), id: "x" })).toBeUndefined();
    expect(parseGameRecord({ ...rec(), mode: "space" })).toBeUndefined();
    expect(parseGameRecord({ ...rec(), me: 5 })).toBeUndefined();
    expect(parseGameRecord({ ...rec(), result: { status: "win", winners: [9] } })).toBeUndefined();
    expect(parseGameRecord({ ...rec(), players: [{ name: "  " }] })).toBeUndefined();
    expect(parseGameRecord({ ...rec(), players: [{ name: "A", bot: "god" }] })).toBeUndefined();
    expect(parseGameRecord(null)).toBeUndefined();
  });
  it("drops unknown fields", () => {
    expect(parseGameRecord({ ...rec(), extra: 1 })).toEqual(rec());
  });
});

describe("outcomes and summary", () => {
  it("reads the outcome from my seat", () => {
    expect(outcomeFor(rec())).toBe("won");
    expect(outcomeFor(rec({ me: 1 }))).toBe("lost");
    expect(outcomeFor(rec({ result: { status: "draw" } }))).toBe("drawn");
    expect(outcomeFor(rec({ me: null }))).toBe("played");
  });
  it("lists opponents", () => {
    expect(opponents(rec()).map((p) => p.name)).toEqual(["Bot"]);
    expect(opponents(rec({ me: null }))).toHaveLength(2);
  });
  it("tallies totals and per game", () => {
    const s = summarize([rec(), rec({ me: 1 }), rec({ result: { status: "draw" } }), rec({ slug: "ludo", me: null })]);
    expect(s.total).toEqual({ played: 4, won: 1, lost: 1, drawn: 1 });
    expect(s.bySlug["tic-tac-toe"]).toEqual({ played: 3, won: 1, lost: 1, drawn: 1 });
    expect(s.bySlug.ludo.played).toBe(1);
    expect(winRate(s.total)).toBe(33);
    expect(winRate({ played: 1, won: 0, lost: 0, drawn: 0 })).toBeNull();
  });
});

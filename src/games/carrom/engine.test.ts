import { describe, expect, it } from "vitest";
import type { BotLevel, Player } from "../types";
import { carromBot } from "./bot";
import { TARGET, carromEngine as engine, colourOfMan, freePos, menLeft, sideOf, teamOf, type CarromMove, type CarromState } from "./engine";
import { BOARD, MAN_R, POCKETS, layout, simulate, strikerAt, type Disc } from "./physics";

const players = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, color: "player-1" }));
const start = (n = 2, variant = "board", firstSeat = 0) => engine.setup(players(n), { variant, firstSeat });

/** A board with only these men on it; the rest are pocketed. */
function only(state: CarromState, men: Record<number, [number, number]>): CarromState {
  return { ...state, discs: state.discs.map((d) => (men[d.n] ? { n: d.n, x: men[d.n][0], y: men[d.n][1], in: false } : { ...d, in: true })) };
}
/** From the bottom seat, straight up the board. */
const up = (pos: number, power = 0.45): CarromMove => ({ pos, dx: 0, dy: -1, power });
/** Aim from the bottom baseline at a man, along the line to a pocket. */
function potShot(man: [number, number], pocket: { x: number; y: number }, power = 0.5): CarromMove {
  const ux = pocket.x - man[0];
  const uy = pocket.y - man[1];
  const len = Math.sqrt(ux * ux + uy * uy);
  const gx = man[0] - (ux / len) * 4.95;
  const gy = man[1] - (uy / len) * 4.95;
  const pos = Math.min(78, Math.max(22, gx + ((gx - pocket.x) / (gy - pocket.y)) * (84.1 - gy)));
  return { pos, dx: gx - pos, dy: gy - 84.1, power };
}
const TL = POCKETS[0];
const TR = POCKETS[1];
const WHITE: [number, number] = [20, 20];
/** Out of the way of the shots above. */
const FAR: [number, number] = [30, 62];

describe("layout and physics", () => {
  it("starts with nine white, nine black and the queen, none touching", () => {
    const d = layout();
    expect(d).toHaveLength(19);
    expect(menLeft(d, "white")).toBe(9);
    expect(menLeft(d, "black")).toBe(9);
    for (const a of d) for (const b of d) if (a.n < b.n) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(MAN_R * 2);
  });

  it("gives the same result every time, and keeps every disc on the board", () => {
    const s = start();
    const at = strikerAt(0, 50);
    const discs: Disc[] = [{ n: 0, ...at, in: false }, ...s.discs];
    const a = simulate(discs, { dx: 0.03, dy: -1, power: 1 });
    expect(simulate(discs, { dx: 0.03, dy: -1, power: 1 })).toEqual(a);
    for (const d of a.discs) {
      expect(d.x).toBeGreaterThan(0);
      expect(d.x).toBeLessThan(BOARD);
    }
    expect(a.events.some((e) => e.kind === "hit")).toBe(true);
  });

  it("puts each side's striker on its own baseline", () => {
    expect(strikerAt(0, 30)).toEqual({ x: 30, y: 84.1 });
    expect(strikerAt(2, 30)).toEqual({ x: 70, y: 15.9 });
    expect(strikerAt(1, 30)).toEqual({ x: 84.1, y: 70 });
    expect(strikerAt(3, 30)).toEqual({ x: 15.9, y: 30 });
  });
});

describe("moves and turns", () => {
  it("refuses bad moves", () => {
    const s = start();
    expect(engine.isValidMove(s, up(50), "p1")).toBe(true);
    expect(engine.isValidMove(s, up(50), "p2")).toBe(false);
    expect(engine.isValidMove(s, up(10), "p1")).toBe(false);
    expect(engine.isValidMove(s, { ...up(50), dy: 1 }, "p1")).toBe(false);
    expect(engine.isValidMove(s, { ...up(50), power: 2 }, "p1")).toBe(false);
    expect(engine.isValidMove(s, { ...up(50), dx: Number.NaN }, "p1")).toBe(false);
    expect(engine.isValidMove(s, null as unknown as CarromMove, "p1")).toBe(false);
    const blocked = only(s, { 2: [50, 84], 11: FAR });
    expect(engine.isValidMove(blocked, up(50), "p1")).toBe(false);
    expect(engine.isValidMove(blocked, up(freePos(blocked, 0)), "p1")).toBe(true);
  });

  it("passes the turn after a miss, without changing the old state", () => {
    const s = only(start(), { 1: [50, 50], 2: FAR, 11: [30, 30] });
    const before = JSON.stringify(s);
    const next = engine.applyMove(s, up(75, 0.1), "p1");
    expect(engine.currentPlayer(next)).toBe("p2");
    expect(JSON.stringify(s)).toBe(before);
  });

  it("goes round all four seats, partners opposite", () => {
    let s = only(start(4), { 1: [50, 50], 2: [40, 40], 3: [60, 60], 11: [40, 60], 12: [60, 40] });
    expect([0, 1, 2, 3].map(teamOf)).toEqual([0, 1, 0, 1]);
    const order: string[] = [];
    for (let i = 0; i < 5; i++) {
      const id = engine.currentPlayer(s)!;
      order.push(id);
      const side = sideOf(s, s.turn);
      const [dx, dy] = [[0, -1], [-1, 0], [0, 1], [1, 0]][side];
      s = engine.applyMove(s, { pos: 76, dx, dy, power: 0.02 }, id);
    }
    expect(order).toEqual(["p1", "p2", "p3", "p4", "p1"]);
  });

  it("gives another turn for pocketing your own man, not a rival's", () => {
    const own = only(start(), { 1: [30, 45], 2: WHITE, 3: FAR, 11: [70, 30] });
    const a = engine.applyMove(own, potShot(WHITE, TL), "p1");
    expect(a.last!.pocketed).toEqual([2]);
    expect(engine.currentPlayer(a)).toBe("p1");
    const theirs = only(start(), { 1: [30, 45], 11: WHITE, 3: FAR, 12: [70, 30] });
    const b = engine.applyMove(theirs, potShot(WHITE, TL), "p1");
    expect(b.last!.pocketed).toEqual([11]);
    expect(b.discs.find((d) => d.n === 11)!.in).toBe(true);
    expect(engine.currentPlayer(b)).toBe("p2");
  });

  it("returns a man and passes the turn when the striker is pocketed", () => {
    const s = only(start(), { 1: [50, 50], 2: FAR, 11: [70, 30] });
    const at = strikerAt(0, 22);
    const next = engine.applyMove(s, { pos: 22, dx: TL.x - at.x, dy: TL.y - at.y, power: 0.7 }, "p1");
    expect(next.last!.foul).toBe(true);
    expect(next.last!.returned).toHaveLength(1);
    expect(menLeft(next.discs, "white")).toBe(2);
    expect(engine.currentPlayer(next)).toBe("p2");
  });
});

describe("the queen", () => {
  const withQueen = (extra: Record<number, [number, number]> = {}) => only(start(), { 1: WHITE, 2: [80, 20], 3: FAR, 11: [30, 45], ...extra });

  it("waits to be covered, then stays covered", () => {
    const a = engine.applyMove(withQueen(), potShot(WHITE, TL), "p1");
    expect(a.last!.queen).toBe("pocketed");
    expect(a.queen).toBe("pending");
    expect(engine.currentPlayer(a)).toBe("p1");
    const b = engine.applyMove(a, potShot([80, 20], TR), "p1");
    expect(b.last!.queen).toBe("covered");
    expect(b.queen).toBe(0);
  });

  it("comes back when the cover shot misses", () => {
    const a = engine.applyMove(withQueen(), potShot(WHITE, TL), "p1");
    const b = engine.applyMove(a, up(76, 0.05), "p1");
    expect(b.last!.queen).toBe("returned");
    expect(b.queen).toBe("board");
    expect(b.discs.find((d) => d.n === 1)!.in).toBe(false);
    expect(engine.currentPlayer(b)).toBe("p2");
  });

  it("can't be taken before one of your own", () => {
    const s = start();
    const spread: CarromState = {
      ...s,
      discs: s.discs.map((d) => (d.n === 1 ? { ...d, x: WHITE[0], y: WHITE[1] } : colourOfMan(d.n) === "white" ? { ...d, x: 42 + (d.n - 2) * 5, y: 25 } : { ...d, x: 46 + (d.n - 11) * 5, y: 32 })),
    };
    const next = engine.applyMove(spread, potShot(WHITE, TL), "p1");
    expect(next.last!.queen).toBe("returned");
    expect(engine.currentPlayer(next)).toBe("p2");
  });
});

describe("finishing", () => {
  it("holds the last man back until the queen is covered", () => {
    const s = only(start(), { 1: [30, 45], 2: WHITE, 11: FAR });
    const next = engine.applyMove(s, potShot(WHITE, TL), "p1");
    expect(engine.getResult(next).status).toBe("playing");
    expect(menLeft(next.discs, "white")).toBe(1);
    expect(engine.currentPlayer(next)).toBe("p2");
  });

  it("wins one board by clearing your men, for the whole team", () => {
    const s = { ...only(start(4), { 2: WHITE, 11: FAR, 12: [35, 50] }), queen: 1 as const };
    const next = engine.applyMove(s, potShot(WHITE, TL), "p1");
    expect(engine.getResult(next)).toEqual({ status: "win", winners: ["p1", "p3"] });
    expect(next.last!.board).toEqual({ team: 0, points: 2, queen: false });
    expect(engine.currentPlayer(next)).toBeNull();
    expect(engine.applyMove(next, up(50), "p1")).toBe(next);
  });

  it("gives the board to the rival if you pocket their last man", () => {
    const s = { ...only(start(), { 2: FAR, 11: WHITE }), queen: 0 as const };
    expect(engine.getResult(engine.applyMove(s, potShot(WHITE, TL), "p1"))).toEqual({ status: "win", winners: ["p2"] });
  });

  it("scores points over several boards, with 3 for the queen until 22", () => {
    const base = { ...only(start(2, "points"), { 2: WHITE, 11: FAR, 12: [35, 50] }), queen: 0 as const };
    const next = engine.applyMove(base, potShot(WHITE, TL), "p1");
    expect(next.points).toEqual([5, 0]);
    expect(next.boardNo).toBe(2);
    expect(next.opener).toBe(1);
    expect(engine.currentPlayer(next)).toBe("p2");
    expect(menLeft(next.discs, "white")).toBe(9);
    const late = engine.applyMove({ ...base, points: [22, 0] }, potShot(WHITE, TL), "p1");
    expect(late.points).toEqual([24, 0]);
    expect(engine.getResult(late).status).toBe("playing");
    const won = engine.applyMove({ ...base, points: [TARGET - 4, 0] }, potShot(WHITE, TL), "p1");
    expect(engine.getResult(won)).toEqual({ status: "win", winners: ["p1"] });
  });
});

describe("bot", () => {
  /** Plays a whole board; returns the winning team, or null if it ran out of shots. */
  function match(a: BotLevel, b: BotLevel, firstSeat: number) {
    let s = start(2, "board", firstSeat);
    let slowest = 0;
    for (let i = 0; i < 160 && s.winner === null; i++) {
      const id = engine.currentPlayer(s)!;
      const t = performance.now();
      const move = carromBot(s, id, id === "p1" ? a : b);
      slowest = Math.max(slowest, performance.now() - t);
      expect(engine.isValidMove(s, move, id)).toBe(true);
      s = engine.applyMove(s, move, id);
    }
    return { winner: s.winner, shots: s.shots, slowest };
  }

  it("hard beats easy most of the time", () => {
    const games = Array.from({ length: 6 }, (_, i) => match("hard", "easy", i % 2));
    if (process.env.BOT_LOG) process.stdout.write(`${JSON.stringify(games)}\n`);
    expect(games.filter((g) => g.winner === 0).length).toBeGreaterThanOrEqual(5);
  }, 60_000);
});

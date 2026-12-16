import { describe, expect, it } from "vitest";
import type { Player } from "../types";
import { ballsLeft, defaultCueSpot, onEight, poolEngine as E, targets, type PoolMove, type PoolState } from "./engine";
import { BALL_R, HEAD_X, aimGuide, canPlaceCue, rack, simulate, type Ball } from "./physics";

const players: Player[] = [
  { id: "a", name: "Ana", color: "player-1" },
  { id: "b", name: "Ben", color: "player-2" },
];
const ball = (n: number, x: number, y: number, pocket: number | null = null): Ball => ({ n, x, y, pocket });
const shot = (dx: number, dy: number, power: number, extra: Partial<PoolMove> = {}): PoolMove => ({ dx, dy, power, top: 0, side: 0, ...extra });

/** A broken table with the given balls on it; every other ball is already potted. */
function table(on: Ball[], groups: PoolState["groups"] = ["solids", "stripes"], turn: 0 | 1 = 0): PoolState {
  const all: Ball[] = [];
  for (let n = 0; n <= 15; n++) all.push(on.find((b) => b.n === n) ?? ball(n, 0, 0, 0));
  return { ...E.setup(players), balls: all, groups, broken: true, inHand: null, turn };
}

// A straight shot into the bottom right corner: cue at (140,40), object at (180,80).
const POT = shot(1, 1, 0.4);

describe("8-ball setup", () => {
  it("racks 15 balls with the cue ball in the kitchen and the 8 in the middle", () => {
    const s = E.setup(players);
    expect(s.balls).toHaveLength(16);
    expect(new Set(s.balls.map((b) => b.n)).size).toBe(16);
    const cue = s.balls.find((b) => b.n === 0)!;
    expect(cue.x).toBeLessThanOrEqual(HEAD_X);
    const eight = s.balls.find((b) => b.n === 8)!;
    expect(eight.y).toBeCloseTo(50);
    expect(s.inHand).toBe("kitchen");
    expect(E.currentPlayer(s)).toBe("a");
    expect(E.currentPlayer(E.setup(players, { firstSeat: 1 }))).toBe("b");
    // No two balls overlap.
    for (const p of s.balls) for (const q of s.balls) if (p !== q) expect((p.x - q.x) ** 2 + (p.y - q.y) ** 2).toBeGreaterThanOrEqual((2 * BALL_R) ** 2);
  });
});

describe("valid moves", () => {
  const s = E.setup(players);
  const cue = { x: 30, y: 50 };
  it("needs the cue ball placed in the kitchen before the break", () => {
    expect(E.isValidMove(s, shot(1, 0, 1, { cue }), "a")).toBe(true);
    expect(E.isValidMove(s, shot(1, 0, 1), "a")).toBe(false);
    expect(E.isValidMove(s, shot(1, 0, 1, { cue: { x: 80, y: 50 } }), "a")).toBe(false);
    expect(E.isValidMove(s, shot(1, 0, 1, { cue: { x: 1, y: 50 } }), "a")).toBe(false);
  });
  it("rejects the wrong player, bad numbers and too much spin", () => {
    expect(E.isValidMove(s, shot(1, 0, 1, { cue }), "b")).toBe(false);
    expect(E.isValidMove(s, shot(0, 0, 1, { cue }), "a")).toBe(false);
    expect(E.isValidMove(s, shot(1, 0, 1.5, { cue }), "a")).toBe(false);
    expect(E.isValidMove(s, shot(NaN, 0, 1, { cue }), "a")).toBe(false);
    expect(E.isValidMove(s, { ...shot(1, 0, 1, { cue }), top: 1, side: 1 }, "a")).toBe(false);
    expect(E.isValidMove(s, "shoot" as unknown as PoolMove, "a")).toBe(false);
  });
  it("can't place the cue ball on another ball", () => {
    const t = { ...table([ball(0, 20, 20), ball(1, 60, 50)]), inHand: "anywhere" as const };
    expect(canPlaceCue(t.balls, 61, 50, false)).toBe(false);
    expect(E.isValidMove(t, shot(1, 0, 0.5, { cue: { x: 61, y: 50 } }), "a")).toBe(false);
    expect(E.isValidMove(t, shot(1, 0, 0.5, { cue: { x: 120, y: 50 } }), "a")).toBe(true);
  });
});

describe("the break", () => {
  it("a hard break is legal and hands the turn over unless a ball drops", () => {
    const s0 = E.setup(players);
    const s = E.applyMove(s0, shot(1, 0.002, 1, { cue: { x: 35, y: 50 } }), "a");
    expect(s.broken).toBe(true);
    expect(s.shots).toBe(1);
    expect(s.last!.foul).toBeNull();
    expect(s.groups).toEqual([null, null]);
    const dropped = s.last!.potted.some((p) => p.n !== 0 && p.n !== 8);
    expect(s.turn).toBe(dropped ? 0 : 1);
  });
  it("puts an 8 potted on the break back on the foot spot", () => {
    // Break straight into a lone 8 near the corner.
    const s0: PoolState = { ...E.setup(players), inHand: null, balls: [ball(0, 140, 40), ...Array.from({ length: 15 }, (_, i) => (i + 1 === 8 ? ball(8, 180, 80) : ball(i + 1, 20 + i * 8, 90)))] };
    const s = E.applyMove(s0, POT, "a");
    expect(s.last!.eight).toBe("respotted");
    expect(s.winner).toBeNull();
    expect(s.balls.find((b) => b.n === 8)!.pocket).toBeNull();
  });
});

describe("after the break", () => {
  it("potting your ball keeps the turn", () => {
    const s = E.applyMove(table([ball(0, 140, 40), ball(3, 180, 80), ball(9, 30, 30), ball(8, 60, 70)]), POT, "a");
    expect(s.last!.potted.map((p) => p.n)).toEqual([3]);
    expect(s.last!.foul).toBeNull();
    expect(s.turn).toBe(0);
    expect(s.last!.again).toBe(true);
  });
  it("the first pot on an open table sets the groups", () => {
    const s = E.applyMove(table([ball(0, 140, 40), ball(11, 180, 80), ball(2, 30, 30), ball(8, 60, 70)], [null, null]), POT, "a");
    expect(s.groups).toEqual(["stripes", "solids"]);
    expect(s.last!.assigned).toBe("stripes");
    expect(s.turn).toBe(0);
  });
  it("hitting the other group first is a foul: ball in hand for the rival", () => {
    const s = E.applyMove(table([ball(0, 140, 40), ball(12, 180, 80), ball(2, 30, 30), ball(8, 60, 70)]), POT, "a");
    expect(s.last!.foul).toBe("wrong-first");
    expect(s.turn).toBe(1);
    expect(s.inHand).toBe("anywhere");
  });
  it("missing everything is a foul", () => {
    const s = E.applyMove(table([ball(0, 140, 40), ball(3, 180, 80), ball(8, 60, 70)]), shot(-1, 0.01, 0.3), "a");
    expect(s.last!.foul).toBe("no-hit");
    expect(s.inHand).toBe("anywhere");
  });
  it("potting the cue ball is a foul", () => {
    // Follow through into the pocket after the object ball.
    const s = E.applyMove(table([ball(0, 140, 40), ball(3, 180, 80), ball(8, 60, 70), ball(10, 30, 30)]), shot(1, 1, 0.5, { top: 1 }), "a");
    expect(s.last!.foul).toBe("scratch");
    expect(s.turn).toBe(1);
    expect(s.balls.find((b) => b.n === 0)!.pocket).not.toBeNull();
    const spot = defaultCueSpot(s);
    expect(canPlaceCue(s.balls, spot.x, spot.y, false)).toBe(true);
    expect(E.isValidMove(s, shot(1, 0, 0.5, { cue: spot }), "b")).toBe(true);
  });
  it("a soft touch that reaches no cushion is a foul", () => {
    const s = E.applyMove(table([ball(0, 100, 50), ball(3, 110, 50), ball(8, 60, 70)]), shot(1, 0, 0.05), "a");
    expect(s.last!.foul).toBe("no-rail");
  });
});

describe("the 8", () => {
  const onTheEight = () => table([ball(0, 140, 40), ball(8, 180, 80), ball(9, 30, 30)]);
  it("needs a called pocket once your group is cleared", () => {
    const s = onTheEight();
    expect(onEight(s, 0)).toBe(true);
    expect(ballsLeft(s, 0)).toBe(0);
    expect(targets(s, 0)).toEqual([8]);
    expect(E.isValidMove(s, POT, "a")).toBe(false);
    expect(E.isValidMove(s, { ...POT, pocket: 5 }, "a")).toBe(true);
    expect(E.isValidMove(s, { ...POT, pocket: 6 }, "a")).toBe(false);
  });
  it("potting it in the called pocket wins", () => {
    const s = E.applyMove(onTheEight(), { ...POT, pocket: 5 }, "a");
    expect(s.winner).toBe(0);
    expect(E.getResult(s)).toEqual({ status: "win", winners: ["a"] });
    expect(E.currentPlayer(s)).toBeNull();
  });
  it("potting it in another pocket loses", () => {
    const s = E.applyMove(onTheEight(), { ...POT, pocket: 0 }, "a");
    expect(s.winner).toBe(1);
    expect(s.last!.eight).toBe("lost");
  });
  it("potting it early loses", () => {
    const s = E.applyMove(table([ball(0, 140, 40), ball(8, 180, 80), ball(2, 30, 30), ball(9, 30, 70)]), POT, "a");
    expect(s.winner).toBe(1);
  });
  it("potting it with the cue ball loses", () => {
    const s = E.applyMove(onTheEight(), { ...POT, top: 1, power: 0.5, pocket: 5 }, "a");
    expect(s.last!.foul).toBe("scratch");
    expect(s.winner).toBe(1);
  });
});

describe("purity and replay", () => {
  it("never changes the old state and gives the same result every time", () => {
    const s0 = E.setup(players);
    const before = JSON.stringify(s0);
    const m = shot(1, 0.004, 0.95, { cue: { x: 30, y: 52 }, side: 0.3 });
    const a = E.applyMove(s0, m, "a");
    const b = E.applyMove(s0, m, "a");
    expect(JSON.stringify(s0)).toBe(before);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    // The board replays the shot from `before` and gets the same table.
    const replay = simulate(a.last!.before, a.last!.move, 4);
    expect(replay.balls).toEqual(E.applyMove(s0, m, "a").last && simulate(a.last!.before, a.last!.move).balls);
    expect(replay.frames!.length).toBeGreaterThan(2);
  });
  it("aim guide finds the ghost ball on the object ball", () => {
    const g = aimGuide([ball(0, 50, 50), ball(5, 100, 50)], 1, 0)!;
    expect(g.ball).toBe(5);
    expect(g.gx).toBeCloseTo(100 - 2 * BALL_R);
    expect(g.obj!.dx).toBeCloseTo(1);
    expect(aimGuide([ball(0, 50, 50)], 1, 0)!.ball).toBeNull();
  });
  it("the rack is the same every game", () => {
    expect(rack()).toEqual(rack());
  });
});

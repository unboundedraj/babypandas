import { describe, expect, it } from "vitest";
import type { BotLevel, Player } from "../types";
import { slingBot } from "./bot";
import { CASTLES, buildCastles } from "./castles";
import { SHOTS_EACH, pandasLeft, slingEngine as engine, type SlingMove, type SlingState } from "./engine";
import { GROUND, simulate, slingAt, type Body } from "./physics";

const players: Player[] = [
  { id: "p1", name: "Ana", color: "player-1" },
  { id: "p2", name: "Ben", color: "player-2" },
];
const start = (firstSeat = 0) => engine.setup(players, { firstSeat });
const shot = (deg: number, power = 0.8, ammo: SlingMove["ammo"] = "boulder", dir = 1): SlingMove => ({ dx: Math.cos((deg * Math.PI) / 180) * dir, dy: -Math.sin((deg * Math.PI) / 180), power, ammo });
/** Lands harmlessly just in front of the sling. */
const dud = (dir = 1) => shot(20, 0, "boulder", dir);
/** Only pandas, on open ground, `xs` for each side. */
const field = (state: SlingState, left: number[], right: number[]): SlingState => {
  const proto = state.bodies.find((b) => b.kind === "panda")!;
  const make = (x: number, side: 0 | 1, id: number): Body => ({ ...proto, id, side, x, y: GROUND - proto.h });
  return { ...state, bodies: [...left.map((x, i) => make(x, 0, i)), ...right.map((x, i) => make(x, 1, 10 + i))] };
};

describe("physics", () => {
  it.each(CASTLES.map((c, i) => [c.name, i] as const))("%s stands by itself", (_, i) => {
    const before = buildCastles(i);
    const sim = simulate(before, { side: 0, dx: 1, dy: -1, power: 0, ammo: "boulder" }, 0, true);
    expect(sim.kos).toEqual([0, 0]);
    expect(sim.broken).toBe(0);
    for (const b of sim.bodies) {
      const a = before.find((x) => x.id === b.id)!;
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(1);
    }
  });

  it("builds the same castle, mirrored, for both sides", () => {
    const b = buildCastles(1);
    const half = b.length / 2;
    for (let i = 0; i < half; i++) expect(b[i].x + b[i + half].x).toBeCloseTo(150);
  });

  it("gives the same result every time, also after a trip through JSON", () => {
    const b = buildCastles(0);
    const l = { side: 0 as const, ...shot(32, 0.93, "triple") };
    const a = simulate(b, l);
    expect(simulate(JSON.parse(JSON.stringify(b)), JSON.parse(JSON.stringify(l)))).toEqual(a);
    expect(simulate(a.bodies, l).bodies).toEqual(simulate(JSON.parse(JSON.stringify(a.bodies)), l).bodies);
  });

  it("splits a triple into three and blows up a cracker", () => {
    const b = buildCastles(0);
    const triple = simulate(b, { side: 0, ...shot(50, 0.7, "triple") }, 2);
    expect(triple.events.some((e) => e.kind === "split")).toBe(true);
    expect(triple.cast!.filter((x) => x.kind === "rock")).toHaveLength(4);
    expect(simulate(b, { side: 0, ...shot(40, 0.8, "cracker") }).events.filter((e) => e.kind === "boom")).toHaveLength(1);
  });

  it("knocks out a panda with a direct hit from either side", () => {
    for (const side of [0, 1] as const) {
      const dir = side === 0 ? 1 : -1;
      const s = field(start(), [], []);
      const target = { ...buildCastles(0).find((b) => b.kind === "panda")!, side: (1 - side) as 0 | 1, x: slingAt(side).x + dir * 40, y: slingAt(side).y };
      expect(simulate([...s.bodies, target], { side, ...shot(5, 1, "boulder", dir) }).kos[1 - side]).toBe(1);
    }
  });
});

describe("rules", () => {
  it("refuses bad moves", () => {
    const s = start();
    expect(engine.isValidMove(s, shot(40), "p1")).toBe(true);
    expect(engine.isValidMove(s, shot(40), "p2")).toBe(false);
    expect(engine.isValidMove(s, shot(40, 0.5, "boulder", -1), "p1")).toBe(false);
    expect(engine.isValidMove(s, shot(40, 1.5), "p1")).toBe(false);
    expect(engine.isValidMove(s, { ...shot(40), dx: Number.NaN }, "p1")).toBe(false);
    expect(engine.isValidMove(s, { ...shot(40), ammo: "nuke" as "boulder" }, "p1")).toBe(false);
    expect(engine.isValidMove(s, null as unknown as SlingMove, "p1")).toBe(false);
  });

  it("takes turns without changing the old state, and the first seat can change", () => {
    const s = start();
    const copy = JSON.stringify(s);
    const next = engine.applyMove(s, dud(), "p1");
    expect(engine.currentPlayer(next)).toBe("p2");
    expect(JSON.stringify(s)).toBe(copy);
    expect(engine.currentPlayer(start(1))).toBe("p2");
  });

  it("runs out of specials", () => {
    let s = start();
    for (let i = 0; i < 2; i++) {
      s = engine.applyMove(s, shot(20, 0, "triple"), "p1");
      s = engine.applyMove(s, dud(-1), "p2");
    }
    expect(s.left[0]).toEqual({ triple: 0, cracker: 2 });
    expect(engine.isValidMove(s, shot(20, 0, "triple"), "p1")).toBe(false);
    expect(engine.isValidMove(s, shot(20, 0, "cracker"), "p1")).toBe(true);
  });

  it("wins by knocking out the last rival panda", () => {
    const s = field(start(), [10], [slingAt(0).x + 24]);
    const next = engine.applyMove(s, { dx: 24, dy: 5, power: 1, ammo: "boulder" }, "p1");
    expect(next.last!.kos).toEqual([0, 1]);
    expect(engine.getResult(next)).toEqual({ status: "win", winners: ["p1"] });
    expect(engine.currentPlayer(next)).toBeNull();
    expect(engine.applyMove(next, dud(-1), "p2")).toBe(next);
  });

  it("ends after 12 shots each: more pandas wins, level is a draw", () => {
    const play = (left: number[], right: number[]) => {
      let s = field(start(), left, right);
      for (let i = 0; i < SHOTS_EACH * 2; i++) {
        expect(engine.getResult(s).status).toBe("playing");
        s = engine.applyMove(s, dud(i % 2 ? -1 : 1), i % 2 ? "p2" : "p1");
      }
      return engine.getResult(s);
    };
    expect(play([10, 20], [140])).toEqual({ status: "win", winners: ["p1"] });
    expect(play([10], [140])).toEqual({ status: "draw" });
  });
});

describe("bot", () => {
  function match(a: BotLevel, b: BotLevel, first: number) {
    let s = start(first);
    let slowest = 0;
    while (s.winner === null) {
      const id = engine.currentPlayer(s)!;
      const t = performance.now();
      const move = slingBot(s, id, id === "p1" ? a : b);
      slowest = Math.max(slowest, performance.now() - t);
      expect(engine.isValidMove(s, move, id)).toBe(true);
      s = engine.applyMove(s, move, id);
    }
    return { winner: s.winner, castle: s.castle, shots: s.shots, left: [pandasLeft(s, 0), pandasLeft(s, 1)], slowest: Math.round(slowest) };
  }

  it("hard beats easy most of the time", () => {
    const games = Array.from({ length: 8 }, (_, i) => match("hard", "easy", i % 2));
    if (process.env.BOT_LOG) process.stdout.write(games.map((g) => JSON.stringify(g)).join("\n") + "\n");
    expect(games.filter((g) => g.winner === 0).length).toBeGreaterThanOrEqual(6);
  }, 60_000);
});

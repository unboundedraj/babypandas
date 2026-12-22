import { describe, expect, it } from "vitest";
import type { BotLevel, Player } from "../types";
import { whoBot } from "./bot";
import { MAX_QUESTION, standing, whoEngine as engine, type WhoMove, type WhoState } from "./engine";
import { FACES, QUESTIONS } from "./faces";

const players: Player[] = [
  { id: "p1", name: "Ana", color: "player-1" },
  { id: "p2", name: "Ben", color: "player-2" },
];
const start = (variant = "list", firstSeat = 0) => engine.setup(players, { variant, firstSeat });
const play = (s: WhoState, ...moves: [string, WhoMove][]) => moves.reduce((acc, [by, m]) => {
  expect(engine.isValidMove(acc, m, by)).toBe(true);
  return engine.applyMove(acc, m, by);
}, s);
/** Both have picked: Ana Mochi (0), Ben Bao (1). */
const picked = (variant = "list") => play(start(variant), ["p1", { type: "pick", face: 0 }], ["p2", { type: "pick", face: 1 }]);

describe("the pandas", () => {
  it("are 24, all different, and every question splits them", () => {
    expect(FACES).toHaveLength(24);
    const keys = FACES.map(({ hat, scarf, mood, glasses, freckles, bamboo }) => JSON.stringify([hat, scarf, mood, glasses, freckles, bamboo]));
    expect(new Set(keys).size).toBe(24);
    for (const q of QUESTIONS) {
      const yes = FACES.filter(q.test).length;
      expect(yes, q.id).toBeGreaterThanOrEqual(3);
      expect(yes, q.id).toBeLessThanOrEqual(21);
    }
  });

  it("are dealt in a new order each round", () => {
    const s = start();
    expect([...s.order].sort((a, b) => a - b)).toEqual(FACES.map((f) => f.id));
  });
});

describe("picking", () => {
  it("lets both pick, in turn on one device and in any order online", () => {
    const s = start();
    expect(engine.currentPlayer(s)).toBe("p1");
    expect(engine.canAct!(s, "p2")).toBe(true);
    const a = play(s, ["p2", { type: "pick", face: 5 }]);
    expect(a.phase).toBe("pick");
    expect(engine.isValidMove(a, { type: "pick", face: 6 }, "p2")).toBe(false);
    const b = play(a, ["p1", { type: "pick", face: 7 }]);
    expect(b.phase).toBe("play");
    expect(engine.currentPlayer(b)).toBe("p1");
  });

  it("hides the rival's panda until the end", () => {
    const s = picked();
    expect(engine.viewFor!(s, "p1").secret).toEqual([0, -1]);
    expect(engine.viewFor!(s, "p2").secret).toEqual([-1, 1]);
    expect(engine.viewFor!(s, null).secret).toEqual([-1, -1]);
    const over = play(s, ["p1", { type: "guess", face: 1 }]);
    expect(engine.viewFor!(over, "p2").secret).toEqual([0, 1]);
  });
});

describe("the question list", () => {
  it("answers truthfully, flips down the ruled-out pandas, and passes the turn", () => {
    const s = picked();
    const q = QUESTIONS.find((x) => x.id === "a-m")!;
    const next = play(s, ["p1", { type: "ask", q: "a-m" }]);
    expect(next.log.at(-1)).toMatchObject({ by: 0, q: "a-m", yes: q.test(FACES[1]) });
    expect(standing(next, 0).every((f) => q.test(FACES[f]) === q.test(FACES[1]))).toBe(true);
    expect(standing(next, 0)).toContain(1);
    expect(engine.currentPlayer(next)).toBe("p2");
    expect(next.down[1]).toEqual([]);
  });

  it("refuses repeats, unknown questions, typed questions and moves out of turn", () => {
    const s = picked();
    const after = play(s, ["p1", { type: "ask", q: "glasses" }], ["p2", { type: "ask", q: "glasses" }]);
    expect(engine.isValidMove(after, { type: "ask", q: "glasses" }, "p1")).toBe(false);
    expect(engine.isValidMove(after, { type: "ask", q: "bow" }, "p1")).toBe(true);
    expect(engine.isValidMove(after, { type: "ask", q: "wings" }, "p1")).toBe(false);
    expect(engine.isValidMove(after, { type: "ask", text: "Is it Bao?" }, "p1")).toBe(false);
    expect(engine.isValidMove(after, { type: "ask", q: "bow" }, "p2")).toBe(false);
    expect(engine.isValidMove(after, null as unknown as WhoMove, "p1")).toBe(false);
  });

  it("can't be answered on a device that doesn't know the rival's panda", () => {
    const hidden = engine.viewFor!(picked(), "p1");
    expect(engine.applyMove(hidden, { type: "ask", q: "bow" }, "p1")).toBe(hidden);
  });
});

describe("ask anything", () => {
  it("waits for the rival's answer, then it's their turn", () => {
    const s = picked("chat");
    expect(engine.isValidMove(s, { type: "ask", q: "bow" }, "p1")).toBe(false);
    const asked = play(s, ["p1", { type: "ask", text: "  Is it\nwearing   a hat? " }]);
    expect(asked.pending).toEqual({ by: 0, text: "Is it wearing a hat?" });
    expect(engine.currentPlayer(asked)).toBe("p2");
    expect(engine.isValidMove(asked, { type: "ask", text: "Hat?" }, "p2")).toBe(false);
    expect(engine.isValidMove(asked, { type: "flip", face: 3 }, "p1")).toBe(false);
    const answered = play(asked, ["p2", { type: "answer", yes: true }]);
    expect(answered.log).toEqual([{ by: 0, text: "Is it wearing a hat?", yes: true }]);
    expect(answered.pending).toBeNull();
    expect(engine.currentPlayer(answered)).toBe("p2");
    expect(answered.down).toEqual([[], []]);
  });

  it("keeps typed questions short and refuses empty ones", () => {
    const s = picked("chat");
    expect(engine.isValidMove(s, { type: "ask", text: " ? " }, "p1")).toBe(false);
    expect(play(s, ["p1", { type: "ask", text: "x".repeat(500) }]).pending!.text).toHaveLength(MAX_QUESTION);
  });

  it("lets players flip pandas down and back up on their turn", () => {
    const s = picked("chat");
    const a = play(s, ["p1", { type: "flip", face: 4 }], ["p1", { type: "flip", face: 9 }]);
    expect(a.down[0]).toEqual([4, 9]);
    expect(engine.currentPlayer(a)).toBe("p1");
    expect(play(a, ["p1", { type: "flip", face: 4 }]).down[0]).toEqual([9]);
    expect(engine.isValidMove(a, { type: "flip", face: 4 }, "p2")).toBe(false);
  });
});

describe("guessing", () => {
  it("wins when right and loses when wrong", () => {
    expect(engine.getResult(play(picked(), ["p1", { type: "guess", face: 1 }]))).toEqual({ status: "win", winners: ["p1"] });
    const wrong = play(picked(), ["p1", { type: "guess", face: 2 }]);
    expect(engine.getResult(wrong)).toEqual({ status: "win", winners: ["p2"] });
    expect(wrong.guess).toEqual({ by: 0, face: 2, right: false });
    expect(engine.currentPlayer(wrong)).toBeNull();
  });

  it("can't name a panda you've flipped down", () => {
    const s = play(picked(), ["p1", { type: "flip", face: 1 }]);
    expect(engine.isValidMove(s, { type: "guess", face: 1 }, "p1")).toBe(false);
  });
});

describe("bot", () => {
  function match(a: BotLevel, b: BotLevel, first: 0 | 1) {
    let s = start("list", first);
    let turns = 0;
    while (s.winner === null && turns < 80) {
      const id = engine.currentPlayer(s)!;
      const move = whoBot(s, id, id === "p1" ? a : b);
      expect(engine.isValidMove(s, move, id)).toBe(true);
      s = engine.applyMove(s, move, id);
      turns++;
    }
    return { winner: s.winner, turns };
  }

  it("always finishes, and hard beats easy more often than not", () => {
    // A guessing game has luck in it, so play enough games to see the difference.
    const games = Array.from({ length: 200 }, (_, i) => match("hard", "easy", (i % 2) as 0 | 1));
    expect(games.every((g) => g.winner !== null)).toBe(true);
    const wins = games.filter((g) => g.winner === 0).length;
    if (process.env.BOT_LOG) process.stdout.write(`hard won ${wins}/200, medium-vs-easy ${Array.from({ length: 200 }, (_, i) => match("medium", "easy", (i % 2) as 0 | 1)).filter((g) => g.winner === 0).length}/200\n`);
    expect(wins).toBeGreaterThanOrEqual(120);
  });

  it("names the panda once only one is left", () => {
    let s = picked();
    s = { ...s, down: [s.order.filter((f) => f !== 1), []] };
    expect(whoBot(s, "p1", "easy")).toEqual({ type: "guess", face: 1 });
  });
});

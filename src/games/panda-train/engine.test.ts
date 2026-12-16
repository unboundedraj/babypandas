import { describe, expect, it } from "vitest";
import {
  COLS,
  POINTS,
  ROWS,
  interval,
  move,
  newGame,
  turn,
  update,
  type State,
} from "./engine";

const moves = (s: State, n: number) => {
  for (let i = 0; i < n && s.phase === "play"; i++) move(s);
};

describe("starting", () => {
  it("waits for the first turn, with three pandas facing right", () => {
    const s = newGame(1);
    expect(s.phase).toBe("ready");
    expect(s.train.length).toBe(3);
    update(s, 5);
    expect(s.train[0]).toEqual({ x: 6, y: 9 });
    turn(s, "right");
    expect(s.phase).toBe("play");
  });

  it("can't start by turning straight back", () => {
    const s = newGame(1);
    turn(s, "left");
    expect(s.phase).toBe("ready");
    turn(s, "up");
    expect(s.phase).toBe("play");
  });
});

describe("moving and turning", () => {
  it("moves one cell per interval, and the followers follow", () => {
    const s = newGame(1);
    turn(s, "right");
    update(s, interval(s) * 1.01);
    expect(s.train.map((c) => c.x)).toEqual([7, 6, 5]);
    expect(s.prev.map((c) => c.x)).toEqual([6, 5, 4]);
  });

  it("queues quick turns so a fast up-then-left makes a tight corner", () => {
    const s = newGame(1);
    turn(s, "right");
    turn(s, "up");
    turn(s, "left");
    move(s);
    move(s);
    expect(s.train[0]).toEqual({ x: 5, y: 8 });
    expect(s.dir).toBe("left");
  });

  it("ignores a turn straight back into the train", () => {
    const s = newGame(1);
    turn(s, "right");
    turn(s, "left");
    move(s);
    expect(s.dir).toBe("right");
  });

  it("speeds up as the train grows, and slows with the slow snack", () => {
    const s = newGame(1, "normal");
    const start = interval(s);
    s.eaten = 20;
    expect(interval(s)).toBeLessThan(start);
    s.slowMoves = 10;
    expect(interval(s)).toBeGreaterThan(start);
    expect(interval(newGame(1, "chill"))).toBeGreaterThan(
      interval(newGame(1, "fast")),
    );
  });
});

describe("eating", () => {
  it("bamboo scores 10 and adds a panda to the end", () => {
    const s = newGame(1);
    turn(s, "right");
    s.food = { x: 7, y: 9 };
    move(s);
    expect(s.score).toBe(POINTS.food);
    expect(s.train.length).toBe(3);
    move(s);
    expect(s.train.length).toBe(4);
    expect(s.prev.length).toBe(4);
    expect(s.prev[3]).toEqual(s.train[3]);
    expect(s.food).not.toEqual({ x: 7, y: 9 });
  });

  it("a golden snack is worth 50 and two pandas; it disappears if you miss it", () => {
    const s = newGame(1);
    turn(s, "right");
    s.bonus = { x: 7, y: 9, kind: "gold", movesLeft: 40 };
    move(s);
    expect(s.score).toBe(POINTS.gold);
    expect(s.grow).toBe(2);
    s.bonus = { x: 0, y: 0, kind: "slow", movesLeft: 2 };
    moves(s, 2);
    expect(s.bonus).toBeNull();
    expect(s.events.some((e) => e.type === "bonusGone")).toBe(true);
  });

  it("the slow snack slows the train for a while", () => {
    const s = newGame(1);
    turn(s, "right");
    s.bonus = { x: 7, y: 9, kind: "slow", movesLeft: 40 };
    move(s);
    expect(s.slowMoves).toBeGreaterThan(0);
    expect(s.score).toBe(POINTS.slow);
  });

  it("every fifth bamboo brings a bonus snack", () => {
    const s = newGame(3);
    turn(s, "right");
    s.eaten = 4;
    s.food = { x: 7, y: 9 };
    move(s);
    expect(s.bonus).not.toBeNull();
  });

  it("food never lands on the train or a rock", () => {
    const s = newGame(5);
    turn(s, "right");
    for (let i = 0; i < 50; i++) {
      s.food = { x: s.train[0].x + 1, y: s.train[0].y };
      if (s.food.x >= COLS - 1) break;
      move(s);
      expect(s.train.some((c) => c.x === s.food.x && c.y === s.food.y)).toBe(
        false,
      );
      expect(s.rocks.some((c) => c.x === s.food.x && c.y === s.food.y)).toBe(
        false,
      );
    }
  });
});

describe("rocks", () => {
  it("every 8 bamboo adds rocks, away from the train's path", () => {
    const s = newGame(7);
    turn(s, "right");
    s.eaten = 7;
    s.food = { x: 7, y: 9 };
    move(s);
    expect(s.stage).toBe(1);
    expect(s.rocks.length).toBeGreaterThanOrEqual(2);
    for (const r of s.rocks) {
      expect(r.x).toBeGreaterThanOrEqual(1);
      expect(r.x).toBeLessThan(COLS - 1);
      expect(r.y === 9 && r.x > 7 && r.x <= 11).toBe(false);
    }
  });
});

describe("crashing", () => {
  it("hitting the fence ends the run", () => {
    const s = newGame(1);
    turn(s, "right");
    moves(s, COLS);
    expect(s.phase).toBe("over");
    expect(s.events.at(-1)).toMatchObject({ type: "crash", into: "wall" });
  });

  it("running into your own train ends the run", () => {
    const s = newGame(1);
    turn(s, "right");
    s.grow = 4;
    moves(s, 4);
    turn(s, "down");
    move(s);
    turn(s, "left");
    move(s);
    turn(s, "up");
    move(s);
    expect(s.phase).toBe("over");
    expect(s.events.at(-1)).toMatchObject({ type: "crash", into: "self" });
  });

  it("the tail moves away in time: chasing it is fine", () => {
    const s = newGame(1);
    turn(s, "right");
    s.train = [
      { x: 5, y: 5 },
      { x: 4, y: 5 },
      { x: 4, y: 6 },
      { x: 5, y: 6 },
    ];
    s.prev = s.train.map((c) => ({ ...c }));
    s.dir = "down";
    s.queue = [];
    s.food = { x: 0, y: 0 };
    move(s);
    expect(s.phase).toBe("play");
  });

  it("rocks end the run", () => {
    const s = newGame(1);
    turn(s, "right");
    s.rocks = [{ x: 7, y: 9 }];
    move(s);
    expect(s.phase).toBe("over");
    expect(s.events.at(-1)).toMatchObject({ into: "rock" });
  });

  it("the field is 18 by 18", () => {
    expect([COLS, ROWS]).toEqual([18, 18]);
  });
});

describe("replays", () => {
  it("is the same game for the same seed and turns", () => {
    const play = () => {
      const s = newGame(11);
      turn(s, "right");
      const dirs = ["down", "right", "up", "right", "down"] as const;
      for (let i = 0; i < 40 && s.phase === "play"; i++) {
        if (i % 3 === 0) turn(s, dirs[(i / 3) % dirs.length]);
        s.food = {
          x: s.train[0].x + (s.dir === "right" ? 1 : 0),
          y: s.train[0].y + (s.dir === "down" ? 1 : s.dir === "up" ? -1 : 0),
        };
        update(s, interval(s));
      }
      return JSON.stringify({ ...s, events: [] });
    };
    expect(play()).toBe(play());
  });
});

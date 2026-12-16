import { describe, expect, it } from "vitest";
import {
  BALL_R,
  BRICK_H,
  BRICK_W,
  H,
  NO_INPUT,
  PADDLE_Y,
  POWER_TIME,
  START_LIVES,
  W,
  applyPower,
  bricksLeft,
  buildBricks,
  newGame,
  step,
  type Input,
  type State,
} from "./engine";
import { COLS, LEVELS } from "./levels";

const input = (over: Partial<Input> = {}): Input => ({ ...NO_INPUT, ...over });
const run = (s: State, frames: number, i: Input = NO_INPUT) => {
  for (let k = 0; k < frames; k++) step(s, i);
};
/** Press launch once (a fresh press is needed). */
const launch = (s: State) => {
  step(s, NO_INPUT);
  step(s, input({ launch: true }));
  step(s, NO_INPUT);
};
const onlyBrick = (
  s: State,
  col: number,
  row: number,
  kind: "normal" | "tough" = "normal",
  hp = 1,
) => {
  s.bricks = [
    {
      id: 999,
      x: 16 + col * BRICK_W,
      y: 84 + row * BRICK_H,
      kind,
      color: "1",
      hp,
      maxHp: hp,
      gift: false,
    },
  ];
  // A second, far-away brick so the level doesn't end.
  s.bricks.push({
    id: 998,
    x: 16,
    y: 84 + 12 * BRICK_H,
    kind: "bamboo",
    color: "3",
    hp: Infinity,
    maxHp: Infinity,
    gift: false,
  });
  s.bricks.push({
    id: 997,
    x: 16 + 11 * BRICK_W,
    y: 84,
    kind: "normal",
    color: "2",
    hp: 1,
    maxHp: 1,
    gift: false,
  });
};

describe("levels", () => {
  it("has 15 levels, every row 12 wide, only known bricks, and something to break", () => {
    expect(LEVELS.length).toBe(15);
    for (const level of LEVELS) {
      for (const row of level.rows) {
        expect(row.length, `${level.name}: "${row}"`).toBe(COLS);
        expect(row).toMatch(/^[.1234kwtTx*]+$/);
      }
      expect(level.rows.join("")).toMatch(/[1234kwtT*]/);
    }
  });

  it("lays bricks out inside the field", () => {
    for (let l = 0; l < LEVELS.length; l++) {
      for (const b of buildBricks(l)) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x + BRICK_W).toBeLessThanOrEqual(W + 0.01);
        expect(b.y + BRICK_H).toBeLessThan(PADDLE_Y - 150);
      }
    }
  });
});

describe("serving and the paddle", () => {
  it("starts with the ball on the paddle, 3 lives, level 1", () => {
    const s = newGame(1);
    expect(s.lives).toBe(START_LIVES);
    expect(s.level).toBe(0);
    expect(s.balls[0].stuck).toBe(true);
  });

  it("the ball rides the paddle until launched, then flies up", () => {
    const s = newGame(1);
    run(s, 10, input({ target: 200 }));
    expect(s.balls[0].x).toBeCloseTo(200);
    launch(s);
    expect(s.balls[0].stuck).toBe(false);
    expect(s.balls[0].vy).toBeLessThan(0);
  });

  it("serves by itself after a few seconds", () => {
    const s = newGame(1);
    run(s, 120 * 7);
    expect(s.balls.every((b) => !b.stuck)).toBe(true);
  });

  it("keyboard moves the paddle and it stays inside the walls", () => {
    const s = newGame(1);
    run(s, 240, input({ left: true }));
    expect(s.paddle.x - s.paddle.w / 2).toBeGreaterThanOrEqual(0);
    run(s, 480, input({ right: true }));
    expect(s.paddle.x + s.paddle.w / 2).toBeLessThanOrEqual(W);
  });

  it("the paddle sends the ball back up, angled by where it hits", () => {
    const s = newGame(1);
    s.bricks = buildBricks(0);
    const b = s.balls[0];
    b.stuck = false;
    b.x = s.paddle.x + 40;
    b.y = PADDLE_Y - 40;
    b.vx = 0;
    b.vy = 300;
    run(s, 30);
    expect(b.vy).toBeLessThan(0);
    expect(b.vx).toBeGreaterThan(0);
  });
});

describe("bricks", () => {
  it("a hit breaks a normal brick, scores 50 and bounces the ball", () => {
    const s = newGame(1);
    onlyBrick(s, 5, 6);
    const b = s.balls[0];
    b.stuck = false;
    b.x = 16 + 5.5 * BRICK_W;
    b.y = 84 + 6 * BRICK_H + 80;
    b.vx = 0;
    b.vy = -300;
    run(s, 40);
    expect(s.bricks.some((x) => x.id === 999)).toBe(false);
    expect(s.score).toBe(50);
    expect(b.vy).toBeGreaterThan(0);
  });

  it("tough bricks take more hits and bamboo never breaks", () => {
    const s = newGame(1);
    onlyBrick(s, 5, 6, "tough", 2);
    const brick = s.bricks[0];
    const b = s.balls[0];
    const shoot = () => {
      b.stuck = false;
      b.x = 16 + 5.5 * BRICK_W;
      b.y = 84 + 7 * BRICK_H + 40;
      b.vx = 0;
      b.vy = -300;
      run(s, 30);
    };
    shoot();
    expect(brick.hp).toBe(1);
    shoot();
    expect(s.bricks.includes(brick)).toBe(false);
    expect(s.score).toBe(20 + 100);
    expect(s.bricks.some((x) => x.kind === "bamboo")).toBe(true);
  });

  it("clearing every breakable brick scores a bonus and moves to the next level", () => {
    const s = newGame(1);
    s.bricks = s.bricks.slice(0, 1);
    s.bricks[0].hp = 1;
    const target = s.bricks[0];
    const b = s.balls[0];
    b.stuck = false;
    b.x = target.x + BRICK_W / 2;
    b.y = target.y + BRICK_H + 60;
    b.vx = 0;
    b.vy = -300;
    run(s, 40);
    expect(s.phase).toBe("clear");
    expect(s.score).toBeGreaterThanOrEqual(1000);
    run(s, 120 * 3);
    expect(s.level).toBe(1);
    expect(s.phase).toBe("play");
    expect(bricksLeft(s)).toBeGreaterThan(0);
  });

  it("after level 15 it loops back to level 1, faster", () => {
    const s = newGame(1, 14);
    const slow = s.speed;
    s.bricks = [];
    run(s, 2);
    run(s, 120 * 3);
    expect(s.level).toBe(0);
    expect(s.loop).toBe(1);
    expect(s.speed).toBeGreaterThan(slow - 200);
  });
});

describe("lives", () => {
  it("losing the last ball costs a life and serves a new one", () => {
    const s = newGame(1);
    launch(s);
    s.balls[0].x = 20;
    s.balls[0].y = H - 5;
    s.balls[0].vx = 0;
    s.balls[0].vy = 300;
    run(s, 10);
    expect(s.lives).toBe(START_LIVES - 1);
    expect(s.balls[0].stuck).toBe(true);
  });

  it("the game ends with the last life", () => {
    const s = newGame(1);
    for (let i = 0; i < START_LIVES; i++) {
      s.balls = [{ x: 20, y: H - 5, vx: 0, vy: 300, stuck: false, offset: 0 }];
      run(s, 5);
    }
    expect(s.phase).toBe("over");
    expect(s.events.some((e) => e.type === "over")).toBe(true);
  });
});

describe("power-ups", () => {
  it("wide grows the paddle for a while", () => {
    const s = newGame(1);
    const w = s.paddle.w;
    applyPower(s, "wide");
    run(s, 120);
    expect(s.paddle.w).toBeGreaterThan(w + 30);
    run(s, 120 * (POWER_TIME + 1));
    expect(s.paddle.w).toBeCloseTo(w);
  });

  it("multi splits the ball into three", () => {
    const s = newGame(1);
    launch(s);
    applyPower(s, "multi");
    expect(s.balls.length).toBe(3);
    expect(new Set(s.balls.map((b) => Math.round(b.vx))).size).toBe(3);
  });

  it("slow slows the balls down", () => {
    const s = newGame(1);
    launch(s);
    run(s, 2);
    const fast = Math.hypot(s.balls[0].vx, s.balls[0].vy);
    applyPower(s, "slow");
    run(s, 2);
    expect(Math.hypot(s.balls[0].vx, s.balls[0].vy)).toBeLessThan(fast * 0.7);
  });

  it("sticky catches the ball on the paddle", () => {
    const s = newGame(1);
    applyPower(s, "sticky");
    const b = s.balls[0];
    b.stuck = false;
    b.x = s.paddle.x + 10;
    b.y = PADDLE_Y - 40;
    b.vx = 0;
    b.vy = 300;
    run(s, 30);
    expect(b.stuck).toBe(true);
  });

  it("life adds a life; catching a power-up scores 100", () => {
    const s = newGame(1);
    applyPower(s, "life");
    expect(s.lives).toBe(START_LIVES + 1);
    expect(s.score).toBe(100);
  });

  it("a falling power-up is caught by the paddle", () => {
    const s = newGame(1);
    s.drops = [{ id: 1, x: s.paddle.x, y: PADDLE_Y - 60, kind: "life" }];
    run(s, 60);
    expect(s.drops).toEqual([]);
    expect(s.lives).toBe(START_LIVES + 1);
  });

  it("gift bricks always drop one", () => {
    const s = newGame(1);
    onlyBrick(s, 5, 6);
    s.bricks[0].gift = true;
    const b = s.balls[0];
    b.stuck = false;
    b.x = 16 + 5.5 * BRICK_W;
    b.y = 84 + 6 * BRICK_H + 80;
    b.vx = 0;
    b.vy = -300;
    run(s, 40);
    expect(s.drops.length).toBe(1);
  });
});

describe("the ball", () => {
  it("never leaves the field sideways or through the top, and never goes flat", () => {
    const s = newGame(5);
    launch(s);
    for (let i = 0; i < 120 * 20; i++) {
      // Keep the paddle under the lowest ball so the game runs on.
      const low = s.balls.reduce((a, b) => (b.y > a.y ? b : a), s.balls[0]);
      step(s, input({ target: low?.x ?? W / 2 }));
      for (const b of s.balls) {
        expect(b.x).toBeGreaterThanOrEqual(BALL_R - 0.01);
        expect(b.x).toBeLessThanOrEqual(W - BALL_R + 0.01);
        expect(b.y).toBeGreaterThanOrEqual(BALL_R - 0.01);
        if (!b.stuck) expect(Math.abs(b.vy)).toBeGreaterThan(s.speed * 0.1);
      }
      if (s.phase !== "play") break;
    }
    expect(s.score).toBeGreaterThan(0);
  });

  it("is the same game for the same seed and inputs", () => {
    const a = newGame(9);
    const b = newGame(9);
    for (const s of [a, b]) {
      launch(s);
      for (let i = 0; i < 1200; i++)
        step(s, input({ target: 200 + (i % 300) }));
    }
    expect(JSON.stringify({ ...a, events: [] })).toBe(
      JSON.stringify({ ...b, events: [] }),
    );
  });
});

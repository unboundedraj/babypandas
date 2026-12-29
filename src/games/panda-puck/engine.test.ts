import { describe, expect, it } from "vitest";
import { H, MALLET_R, W, aim, botAim, clampMallet, newGame, step, type BotLevel, type State } from "./engine";

const run = (s: State, n: number) => {
  for (let i = 0; i < n; i++) step(s);
};

describe("Panda Puck", () => {
  it("keeps each mallet in its own half and inside the rink", () => {
    expect(clampMallet(0, -50, 0)).toEqual([MALLET_R, H / 2 + MALLET_R]);
    expect(clampMallet(1, 9999, 9999)).toEqual([W - MALLET_R, H / 2 - MALLET_R]);
    const s = newGame();
    aim(s, 0, 200, 0);
    run(s, 60);
    expect(s.mallets[0].y).toBeGreaterThanOrEqual(H / 2 + MALLET_R - 0.01);
  });

  it("mallets move towards their aim at a capped speed", () => {
    const s = newGame();
    aim(s, 0, 40, H - 40);
    step(s);
    const m = s.mallets[0];
    expect(Math.hypot(m.x - 200, m.y - (H - 90))).toBeLessThan(1700 / 60 + 1);
    run(s, 30);
    expect(m.x).toBeCloseTo(40, 0);
    expect(m.y).toBeCloseTo(H - 40, 0);
  });

  it("a moving mallet knocks the puck away", () => {
    const s = newGame();
    s.puck = { x: 200, y: H - 160, vx: 0, vy: 0 };
    s.mallets[1].x = s.mallets[1].tx = 40;
    aim(s, 0, 200, H / 2);
    run(s, 8);
    expect(s.puck.vy).toBeLessThan(-300);
    expect(s.events.some((e) => e.type === "hit" && e.seat === 0)).toBe(true);
  });

  it("bounces off the walls and slows down", () => {
    const s = newGame();
    s.puck = { x: 100, y: 300, vx: -800, vy: 0 };
    run(s, 30);
    expect(s.puck.vx).toBeGreaterThan(0);
    const sp = Math.hypot(s.puck.vx, s.puck.vy);
    expect(sp).toBeLessThan(800);
  });

  it("scores through the goal mouth but bounces off the end wall beside it", () => {
    const s = newGame();
    s.puck = { x: 30, y: 100, vx: 0, vy: -900 };
    s.mallets[1].x = s.mallets[1].tx = W - 40;
    run(s, 30);
    expect(s.scores).toEqual([0, 0]);
    const g = newGame();
    g.puck = { x: W / 2, y: 120, vx: 0, vy: -1200 };
    g.mallets[1].x = g.mallets[1].tx = 40;
    run(g, 20);
    expect(g.scores).toEqual([1, 0]);
    expect(g.phase).toBe("goal");
    expect(g.serve).toBe(1);
    run(g, 80);
    expect(g.phase).toBe("play");
    expect(g.puck.y).toBeLessThan(H / 2);
  });

  it("ends at the target", () => {
    const s = newGame(5);
    s.scores = [0, 4];
    s.puck = { x: W / 2, y: H - 120, vx: 0, vy: 1200 };
    s.mallets[0].x = s.mallets[0].tx = 40;
    run(s, 20);
    expect(s.phase).toBe("over");
    expect(s.winner).toBe(1);
  });

  it("a fast puck straight at a mallet bounces back", () => {
    for (let i = -10; i <= 10; i += 5) {
      const s = newGame();
      s.puck = { x: 200 + i, y: 300, vx: 0, vy: -1500 };
      run(s, 12);
      expect(s.puck.vy).toBeGreaterThan(0);
      expect(s.scores).toEqual([0, 0]);
    }
  });

  it("the bot scores against a player who doesn't move", () => {
    for (const level of ["easy", "medium", "hard"] as BotLevel[]) {
      const s = newGame(5, 1);
      for (let i = 0; i < 60 * 20 && s.scores[1] === 0; i++) {
        botAim(s, level, Math.sin(i * 0.05) * 0.7);
        step(s);
      }
      expect(s.scores[1]).toBe(1);
    }
  });

  it("Hard blocks shots at its goal more often than Easy", () => {
    const saves = (level: BotLevel) => {
      let saved = 0;
      for (let i = 0; i < 20; i++) {
        const s = newGame();
        const x0 = 60 + i * 14;
        const y0 = H * 0.55;
        const t = y0 / 1300;
        s.puck = { x: x0, y: y0, vx: (W / 2 + (i % 3 - 1) * 40 - x0) / t, vy: -1300 };
        // The bot starts out of position.
        s.mallets[1].x = s.mallets[1].tx = i % 2 ? 60 : W - 60;
        s.mallets[1].y = s.mallets[1].ty = 200;
        for (let f = 0; f < 90 && s.phase === "play"; f++) {
          botAim(s, level, 0);
          step(s);
        }
        if (s.scores[0] === 0) saved++;
      }
      return saved;
    };
    expect(saves("hard")).toBeGreaterThan(saves("easy"));
    expect(saves("hard")).toBeGreaterThanOrEqual(14);
  });
});

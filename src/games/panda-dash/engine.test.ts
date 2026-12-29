import { describe, expect, it } from "vitest";
import { GROUND, NO_INPUT, PANDA_X, POINTS, newGame, pandaBox, score, step, type Input, type State, type Thing } from "./engine";

const run = (s: State, n: number, input: Input = NO_INPUT) => {
  for (let i = 0; i < n; i++) step(s, input);
};
const jump = { jump: true, duck: false };
const thing = (s: State, t: Partial<Thing>): Thing => {
  const full: Thing = { id: s.nextId++, kind: "rock", x: 300, y: GROUND - 30, w: 32, h: 30, n: 0, taken: false, ...t };
  s.things.push(full);
  return full;
};

/** Jumps or ducks for what's coming, like a careful player. */
function autopilot(s: State): Input {
  const box = pandaBox(s);
  const ahead = s.things.filter((t) => t.kind !== "bao" && t.x + t.w > box.x - 4 && t.x < PANDA_X + s.speed * 0.36).sort((a, b) => a.x - b.x)[0];
  if (!ahead) return NO_INPUT;
  const duckable = ahead.kind === "branch" || (ahead.kind === "crow" && ahead.n === 1);
  if (ahead.kind === "crow" && ahead.n === 2) return NO_INPUT;
  if (duckable) return { jump: false, duck: ahead.x < PANDA_X + s.speed * 0.25 };
  return { jump: !s.panda.air && ahead.x < PANDA_X + s.speed * 0.2, duck: false };
}

describe("panda dash engine", () => {
  it("waits for the first jump, then runs faster and faster", () => {
    const s = newGame(1);
    run(s, 60);
    expect(s.phase).toBe("ready");
    expect(score(s)).toBe(0);
    step(s, jump);
    expect(s.phase).toBe("play");
    const v0 = s.speed;
    run(s, 300);
    expect(s.speed).toBeGreaterThan(v0);
    expect(score(s)).toBeGreaterThan(0);
  });

  it("jumps on a fresh press only, and higher when held", () => {
    const peak = (hold: boolean) => {
      const s = newGame(2);
      step(s, jump);
      s.things = [];
      s.gap = 1e9;
      let top = GROUND;
      for (let i = 0; i < 90; i++) {
        step(s, hold ? jump : i < 2 ? jump : NO_INPUT);
        top = Math.min(top, s.panda.y);
      }
      return GROUND - top;
    };
    const short = peak(false);
    const long = peak(true);
    expect(short).toBeGreaterThan(110);
    expect(long).toBeGreaterThan(short + 20);
    // Holding the key doesn't bounce again on landing.
    const s = newGame(3);
    step(s, jump);
    s.events = [];
    s.gap = 1e9;
    let jumps = 0;
    for (let i = 0; i < 200; i++) {
      step(s, jump);
      jumps += s.events.filter((e) => e.type === "jump").length;
      s.events = [];
    }
    expect(jumps).toBe(0);
  });

  it("hitting a rock ends the run; jumping it doesn't", () => {
    const s = newGame(4);
    step(s, jump);
    run(s, 60);
    s.things = [];
    s.gap = 1e9;
    thing(s, { x: PANDA_X + 40 });
    run(s, 30);
    expect(s.phase).toBe("over");

    const t = newGame(4);
    step(t, jump);
    run(t, 60);
    t.things = [];
    t.gap = 1e9;
    thing(t, { x: PANDA_X + 120 });
    step(t, jump);
    run(t, 60, jump);
    expect(t.phase).toBe("play");
  });

  it("ducking slips under a low branch; standing doesn't", () => {
    const go = (duck: boolean) => {
      const s = newGame(5);
      step(s, jump);
      run(s, 60);
      s.things = [];
      s.gap = 1e9;
      thing(s, { kind: "branch", x: PANDA_X + 40, y: GROUND - 92, w: 120, h: 52 });
      run(s, 60, { jump: false, duck });
      return s.phase;
    };
    expect(go(true)).toBe("play");
    expect(go(false)).toBe("over");
  });

  it("buns add points", () => {
    const s = newGame(6);
    step(s, jump);
    run(s, 60);
    s.things = [];
    s.gap = 1e9;
    thing(s, { kind: "bao", x: PANDA_X - 10, y: GROUND - 40, w: 28, h: 24 });
    step(s, NO_INPUT);
    expect(s.bonus).toBe(POINTS.bao);
  });

  it("a careful player can keep running: obstacles always leave room", () => {
    const scores: number[] = [];
    for (const seed of [21, 22, 23, 24, 25]) {
      const s = newGame(seed);
      step(s, jump);
      for (let i = 0; i < 60 * 150 && s.phase === "play"; i++) step(s, autopilot(s));
      scores.push(score(s));
    }
    expect(Math.min(...scores)).toBeGreaterThan(1500);
  });

  it("replays exactly from the same seed", () => {
    const play = () => {
      const s = newGame(42);
      step(s, jump);
      for (let i = 0; i < 60 * 40 && s.phase === "play"; i++) step(s, autopilot(s));
      return `${score(s)}:${s.things.length}:${s.phase}`;
    };
    expect(play()).toBe(play());
  });
});

import { describe, expect, it } from "vitest";
import {
  BALLOON_R,
  NO_INPUT,
  PANDA_Y,
  POINTS,
  PX_PER_M,
  W,
  metres,
  newGame,
  score,
  step,
  swatCentre,
  type Input,
  type State,
  type Thing,
} from "./engine";

const input = (over: Partial<Input> = {}): Input => ({ ...NO_INPUT, ...over });
const run = (s: State, frames: number, i: Input = NO_INPUT) => {
  for (let k = 0; k < frames; k++) step(s, i);
};
const started = (seed = 1) => {
  const s = newGame(seed);
  step(s, input({ right: true }));
  s.nextAt = Infinity; // no random patterns unless a test wants them
  return s;
};

describe("starting and steering", () => {
  it("waits until the player moves", () => {
    const s = newGame(1);
    run(s, 120);
    expect(s.phase).toBe("ready");
    expect(s.height).toBe(0);
    step(s, input({ left: true }));
    expect(s.phase).toBe("play");
  });

  it("glides toward the pointer and stays on screen", () => {
    const s = started();
    run(s, 60, input({ target: 100 }));
    expect(s.panda.x).toBeCloseTo(100, 0);
    run(s, 60, input({ target: 9999 }));
    expect(s.panda.x).toBeLessThan(W);
  });

  it("the balloon swings after the panda on its string", () => {
    const s = started();
    run(s, 4, input({ target: 60 }));
    expect(s.balloon.x).toBeGreaterThan(s.panda.x);
    run(s, 120, input({ target: 60 }));
    expect(Math.abs(s.balloon.x - s.panda.x)).toBeLessThan(3);
    expect(s.balloon.y).toBeLessThan(PANDA_Y);
  });

  it("climbs faster the higher it goes", () => {
    const s = started();
    const slow = s.rise;
    s.height = PX_PER_M * 500;
    run(s, 2);
    expect(s.rise).toBeGreaterThan(slow);
    expect(metres(s)).toBeGreaterThanOrEqual(500);
  });
});

describe("obstacles", () => {
  const add = (s: State, t: Thing) => s.things.push(t);

  it("a bamboo wall pops the balloon unless you go through the gap", () => {
    const s = started();
    add(s, {
      id: 1,
      kind: "wall",
      y: s.balloon.y - 60,
      h: 22,
      gap: 160,
      gapX: 380,
      baseX: 380,
      slide: 0,
      slideSpeed: 0,
      phase: 0,
    });
    run(s, 60, input({ target: W / 2 }));
    expect(s.phase).toBe("over");
    expect(s.events.at(-1)).toMatchObject({ type: "pop", by: "wall" });

    const t = started();
    add(t, {
      id: 1,
      kind: "wall",
      y: t.balloon.y - 140,
      h: 22,
      gap: 160,
      gapX: 380,
      baseX: 380,
      slide: 0,
      slideSpeed: 0,
      phase: 0,
    });
    run(t, 200, input({ target: 380 }));
    expect(t.phase).toBe("play");
  });

  it("sliding walls move their gap", () => {
    const s = started();
    add(s, {
      id: 1,
      kind: "wall",
      y: 100,
      h: 22,
      gap: 160,
      gapX: 240,
      baseX: 240,
      slide: 60,
      slideSpeed: 2,
      phase: 0,
    });
    run(s, 30);
    const wall = s.things[0] as Extract<Thing, { kind: "wall" }>;
    expect(wall.gapX).not.toBe(240);
  });

  it("pinwheels spin and pop the balloon", () => {
    const s = started();
    add(s, {
      id: 1,
      kind: "pinwheel",
      x: W / 2,
      y: s.balloon.y - 30,
      len: 160,
      a: 0,
      spin: 2,
    });
    run(s, 10);
    expect(s.phase).toBe("over");
  });

  it("a bird hitting the balloon pops it", () => {
    const s = started();
    add(s, {
      id: 1,
      kind: "bird",
      x: s.balloon.x - 60,
      y: s.balloon.y,
      vx: 300,
      vy: 0,
      r: 14,
      knocked: false,
      a: 0,
      spin: 0,
    });
    run(s, 30);
    expect(s.phase).toBe("over");
  });

  it("stars are collected for points", () => {
    const s = started();
    add(s, {
      id: 1,
      kind: "star",
      x: s.balloon.x,
      y: s.balloon.y - BALLOON_R - 20,
      taken: false,
    });
    run(s, 30);
    expect(s.bonus).toBe(POINTS.star);
    expect(s.events.some((e) => e.type === "star")).toBe(true);
  });
});

describe("the paw", () => {
  it("swats a bird or acorn away for 25 points; it can't hurt after", () => {
    const s = started();
    const paw = swatCentre(s);
    s.things.push({
      id: 1,
      kind: "acorn",
      x: paw.x + 20,
      y: paw.y - 30,
      vx: 0,
      vy: 0,
      r: 11,
      knocked: false,
      a: 0,
      spin: 0,
    });
    step(s, input({ swat: true }));
    const acorn = s.things[0] as Extract<Thing, { knocked: boolean }>;
    expect(acorn.knocked).toBe(true);
    expect(acorn.vx).toBeGreaterThan(0);
    expect(s.bonus).toBe(POINTS.swat);
    run(s, 90);
    expect(s.phase).toBe("play");
  });

  it("needs a fresh press and has a short cooldown", () => {
    const s = started();
    step(s, input({ swat: true }));
    expect(s.swat.active).toBeGreaterThan(0);
    run(s, 15, input({ swat: true }));
    expect(s.swat.active).toBe(0);
    step(s, NO_INPUT);
    step(s, input({ swat: true }));
    expect(s.swat.active).toBe(0);
    run(s, 30);
    step(s, input({ swat: true }));
    expect(s.swat.active).toBeGreaterThan(0);
  });

  it("can't swat walls or pinwheels", () => {
    const s = started();
    s.things.push({
      id: 1,
      kind: "pinwheel",
      x: s.balloon.x,
      y: s.balloon.y - 70,
      len: 160,
      a: 0,
      spin: 0,
    });
    step(s, input({ swat: true }));
    run(s, 40);
    expect(s.phase).toBe("over");
  });
});

describe("a whole climb", () => {
  it("spawns patterns as it climbs, and the score is metres plus bonuses", () => {
    const s = newGame(4);
    step(s, input({ right: true }));
    let maxThings = 0;
    for (let i = 0; i < 60 * 20 && s.phase === "play"; i++) {
      step(s, input({ target: W / 2 }));
      maxThings = Math.max(maxThings, s.things.length);
    }
    expect(maxThings).toBeGreaterThan(0);
    expect(score(s)).toBe(metres(s) + s.bonus);
  });

  it("is the same climb for the same seed and inputs", () => {
    const play = () => {
      const s = newGame(8);
      for (let i = 0; i < 1500; i++)
        step(s, input({ target: 100 + ((i * 3) % 280), swat: i % 40 < 2 }));
      return JSON.stringify({ ...s, events: [] });
    };
    expect(play()).toBe(play());
  });
});

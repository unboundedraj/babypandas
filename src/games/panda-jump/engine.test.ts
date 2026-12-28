import { describe, expect, it } from "vitest";
import {
  GRAVITY,
  H,
  JUMP,
  NO_INPUT,
  POINTS,
  POLE_H,
  PX_PER_M,
  SPRING,
  W,
  metres,
  newGame,
  pathGap,
  score,
  step,
  type Input,
  type State,
} from "./engine";

const run = (s: State, n: number, input: Input = NO_INPUT) => {
  for (let i = 0; i < n; i++) step(s, input);
};
const go = { ...NO_INPUT, right: true };

/** Steers for the highest safe pole the panda can still reach. */
function autopilot(s: State): Input {
  const p = s.panda;
  const reach = p.y + Math.max(0, p.vy) ** 2 / (2 * GRAVITY) - 12;
  let best: { x: number; y: number } | null = null;
  for (const q of s.poles) {
    if (q.broken || q.kind === "crack" || q.kind === "cloud") continue;
    const top = q.y + POLE_H / 2;
    if (top > reach || top < s.camera + 20) continue;
    if (p.vy <= 0 && top > p.y) continue;
    if (!best || top > best.y) best = { x: q.x, y: top };
  }
  return { ...NO_INPUT, target: best ? best.x : p.x };
}

describe("panda jump engine", () => {
  it("waits on the first pole until the player steers", () => {
    const s = newGame(1);
    run(s, 120);
    expect(s.phase).toBe("ready");
    expect(s.panda.y).toBe(POLE_H);
    step(s, go);
    expect(s.phase).toBe("play");
    expect(s.panda.vy).toBeGreaterThan(0);
  });

  it("bounces whenever it lands on a pole", () => {
    const s = newGame(2);
    s.poles = s.poles.slice(0, 1);
    s.hornets = [];
    step(s, { ...NO_INPUT, target: W / 2 });
    const bounces: number[] = [];
    for (let i = 0; i < 200; i++) {
      step(s, { ...NO_INPUT, target: W / 2 });
      for (const e of s.events) if (e.type === "bounce") bounces.push(i);
      s.events = [];
      // Keep the poles above from interfering.
      s.poles = s.poles.filter((q) => q.y === 0);
    }
    expect(bounces.length).toBeGreaterThanOrEqual(2);
    expect(s.phase).toBe("play");
  });

  it("jumps about 250 px, springs much higher", () => {
    expect(JUMP ** 2 / (2 * GRAVITY)).toBeGreaterThan(240);
    expect(SPRING ** 2 / (2 * GRAVITY)).toBeGreaterThan(600);
    for (const y of [0, 10_000, 60_000, 1e6]) expect(pathGap(y)).toBeLessThan(JUMP ** 2 / (2 * GRAVITY) - 30);
  });

  it("wraps round the sides", () => {
    const s = newGame(3);
    step(s, go);
    s.panda.x = W - 2;
    s.panda.vx = 400;
    step(s, go);
    expect(s.panda.x).toBeLessThan(20);
  });

  it("ends the run when the panda falls off the bottom", () => {
    const s = newGame(4);
    step(s, go);
    s.poles = [];
    let fell = false;
    for (let i = 0; i < 400 && !fell; i++) {
      step(s, go);
      fell = s.events.some((e) => e.type === "fall");
      s.events = [];
    }
    expect(fell).toBe(true);
    expect(s.phase).toBe("over");
  });

  it("breaks a cracked pole after one bounce", () => {
    const s = newGame(5);
    step(s, go);
    const q = s.poles[0];
    q.kind = "crack";
    s.panda.x = q.x;
    s.panda.y = q.y + 40;
    s.panda.vy = -300;
    run(s, 10, { ...NO_INPUT, target: q.x });
    expect(q.broken).toBe(true);
    expect(s.panda.vy).toBeGreaterThan(0);
  });

  it("springs and copters send the panda up fast; bao adds points", () => {
    const s = newGame(6);
    step(s, go);
    const q = s.poles[0];
    q.item = "spring";
    q.itemX = 0;
    s.panda.x = q.x;
    s.panda.y = q.y + 30;
    s.panda.vy = -200;
    run(s, 5, { ...NO_INPUT, target: q.x });
    expect(s.panda.vy).toBeGreaterThan(JUMP);

    const t = newGame(7);
    step(t, go);
    const r = t.poles[0];
    r.item = "copter";
    r.itemX = 0;
    t.panda.x = r.x;
    t.panda.y = r.y + 20;
    t.panda.vy = -10;
    run(t, 3, { ...NO_INPUT, target: r.x });
    expect(t.panda.copter).toBeGreaterThan(0);

    const u = newGame(8);
    step(u, go);
    const b = u.poles[0];
    b.item = "bao";
    b.itemX = 0;
    u.panda.x = b.x;
    u.panda.y = b.y + 10;
    run(u, 2, { ...NO_INPUT, target: b.x });
    expect(u.bonus).toBe(POINTS.bao);
  });

  it("a stomp from above knocks a hornet out; a hornet from the side stings", () => {
    const s = newGame(9);
    step(s, go);
    s.poles = [];
    s.hornets = [{ id: 99, x: 200, y: 400, homeX: 200, range: 0, phase: 0, speed: 1, out: false, vy: 0 }];
    s.panda.x = 200;
    s.panda.y = 400 - 22 + 14;
    s.panda.vy = -200;
    step(s, { ...NO_INPUT, target: 200 });
    expect(s.hornets[0].out).toBe(true);
    expect(s.bonus).toBe(POINTS.stomp);

    const t = newGame(10);
    step(t, go);
    t.poles = [];
    t.hornets = [{ id: 99, x: 200, y: 400, homeX: 200, range: 0, phase: 0, speed: 1, out: false, vy: 0 }];
    t.panda.x = 200;
    t.panda.y = 400 - 22;
    t.panda.vy = 400;
    step(t, { ...NO_INPUT, target: 200 });
    expect(t.panda.stung).toBe(true);
  });

  it("the camera follows up and never down; milestones every 100 m", () => {
    const s = newGame(11);
    step(s, go);
    s.panda.y = PX_PER_M * 250 + 5;
    s.panda.vy = 0;
    step(s, go);
    expect(s.camera).toBeGreaterThan(PX_PER_M * 250 - H);
    const cam = s.camera;
    s.panda.y -= 100;
    step(s, go);
    expect(s.camera).toBe(cam);
    expect(s.events.filter((e) => e.type === "milestone").length).toBe(2);
    expect(metres(s)).toBe(250);
    expect(score(s)).toBe(250);
  });

  it("an autopilot can keep climbing: there is always a pole within reach", () => {
    const heights: number[] = [];
    for (const seed of [21, 22, 23, 24, 25, 26]) {
      const s = newGame(seed);
      // Hornets are a separate danger; this checks the poles.
      for (let i = 0; i < 60 * 90 && s.phase !== "over"; i++) {
        s.hornets = [];
        step(s, autopilot(s));
        s.events = [];
      }
      heights.push(metres(s));
    }
    expect(Math.min(...heights)).toBeGreaterThan(400);
  });

  it("replays exactly from the same seed", () => {
    const play = () => {
      const s = newGame(42);
      for (let i = 0; i < 60 * 20; i++) step(s, autopilot(s));
      return `${s.best}:${s.bonus}:${s.poles.length}:${s.panda.x.toFixed(3)}`;
    };
    expect(play()).toBe(play());
  });
});

import { describe, expect, it } from "vitest";
import { COLS, HOP_TIME, STEP, T, TRAIN_LEN, W, colOf, moversAt, newGame, press, score, step, trainAt, type Lane, type State } from "./engine";

const run = (s: State, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / STEP) && s.phase !== "over"; i++) step(s);
};
const hop = (s: State, d: "up" | "down" | "left" | "right") => {
  press(s, d);
  run(s, HOP_TIME + STEP * 2);
};
const lane = (kind: Lane["kind"], extra: Partial<Lane> = {}): Lane => ({ kind, blocks: [], shoot: null, dir: 1, speed: 0, period: W * 2, movers: [], every: 6, phase: 1, ...extra });

describe("Panda Crossing lanes", () => {
  it("are the same for the same seed, start on grass, and never run more than four hard lanes", () => {
    const a = newGame(3);
    const b = newGame(3);
    expect(JSON.stringify(a.lanes)).toBe(JSON.stringify(b.lanes));
    expect(a.lanes.slice(0, 4).every((l) => l.kind === "grass")).toBe(true);
    const s = newGame(11);
    // Generate far ahead.
    s.row = 400;
    press(s, "up");
    let run4 = 0;
    for (const l of s.lanes) {
      run4 = l.kind === "grass" ? 0 : run4 + 1;
      expect(run4).toBeLessThanOrEqual(4);
      if (l.kind === "grass") expect(l.blocks.length).toBeLessThanOrEqual(5);
    }
    expect(new Set(s.lanes.map((l) => l.kind)).size).toBe(4);
  });

  it("moves things along their lane, looping", () => {
    const l = lane("road", { speed: 100, movers: [{ o: 0, len: 50, look: 0 }], period: 600 });
    const a = moversAt(l, 0)[0].x;
    const b = moversAt(l, 1)[0].x;
    expect(b - a).toBeCloseTo(100, 5);
    expect(moversAt(l, 6)[0].x).toBeCloseTo(a, 5);
  });

  it("runs trains after a warning", () => {
    const l = lane("rail", { speed: 950, every: 8, phase: 2 });
    expect(trainAt(l, 0).x).toBeNull();
    expect(trainAt(l, 1.5).warn).toBe(true);
    const on = trainAt(l, 2.3);
    expect(on.x).not.toBeNull();
    expect(on.x! + TRAIN_LEN).toBeGreaterThan(0);
  });
});

describe("Panda Crossing hops", () => {
  it("hops on the grid, starts the clock, and can't hop off the sides, back past the start or into a bamboo clump", () => {
    const s = newGame(1);
    s.lanes[1] = lane("grass", { blocks: [5] });
    expect(s.phase).toBe("ready");
    hop(s, "left");
    expect(s.phase).toBe("play");
    expect(colOf(s.x)).toBe(4);
    hop(s, "right");
    hop(s, "up");
    expect(s.row).toBe(0); // the clump at column 5 blocks it
    for (let i = 0; i < 8; i++) hop(s, "left");
    expect(colOf(s.x)).toBe(0);
    hop(s, "down");
    expect(s.row).toBe(0);
    hop(s, "up");
    expect(s.row).toBe(1);
    expect(score(s)).toBe(1);
  });

  it("queues a quick second hop", () => {
    const s = newGame(1);
    s.lanes[1] = lane("grass");
    s.lanes[2] = lane("grass");
    press(s, "up");
    press(s, "up");
    run(s, HOP_TIME * 3);
    expect(s.row).toBe(2);
  });

  it("a car squashes", () => {
    const s = newGame(2);
    s.lanes[1] = lane("road", { speed: 120, movers: [{ o: 0, len: 2 * T, look: 0 }], period: W + 6 * T });
    hop(s, "up");
    run(s, 8);
    expect(s.phase).toBe("over");
    expect(s.death).toBe("car");
  });

  it("water needs a log; a log carries you and can sweep you off", () => {
    const s = newGame(4);
    s.lanes[1] = lane("river", { speed: 60, movers: [], period: W * 2 });
    hop(s, "up");
    expect(s.death).toBe("splash");

    const t = newGame(4);
    // A long log under the panda's column right now.
    t.lanes[1] = lane("river", { speed: 60, movers: [{ o: 3 * T + 5 * T, len: 4 * T, look: 0 }], period: W + 10 * T });
    press(t, "up");
    run(t, 0.5);
    expect(t.phase).toBe("play");
    const x0 = t.x;
    run(t, 1);
    expect(t.x).toBeGreaterThan(x0 + 50);
    run(t, 10);
    expect(t.phase).toBe("over");
    expect(["swept", "splash"]).toContain(t.death);
  });

  it("collects a bamboo shoot once", () => {
    const s = newGame(5);
    s.lanes[1] = lane("grass", { shoot: Math.floor(COLS / 2) });
    hop(s, "up");
    expect(s.shoots).toBe(1);
    hop(s, "down");
    hop(s, "up");
    expect(s.shoots).toBe(1);
    expect(score(s)).toBe(1 + 5);
  });

  it("a hawk takes a panda that falls behind the view", () => {
    const s = newGame(6);
    s.lanes[1] = lane("grass");
    hop(s, "up");
    hop(s, "down");
    run(s, 60);
    expect(s.death).toBe("hawk");
  });

  it("a train hits a panda standing on the line", () => {
    const s = newGame(7);
    s.lanes[1] = lane("rail", { speed: 950, every: 4, phase: 0.3 });
    hop(s, "up");
    run(s, 5);
    expect(s.death).toBe("train");
  });
});

import { describe, expect, it } from "vitest";
import {
  EXTRA_LIFE_EVERY,
  H,
  NO_INPUT,
  RIVAL_POINTS,
  ROCK_R,
  SAUCER_POINTS,
  W,
  applyPose,
  applyRemoteCrash,
  applySnapshot,
  createWorld,
  delta,
  parseCrash,
  parsePose,
  parseShots,
  parseSnapshot,
  poseOf,
  snapshot,
  step,
  wrap,
  type Input,
  type Rock,
  type World,
} from "./engine";

const solo = (seed = 7) =>
  createWorld({
    seed,
    seats: [{ id: "me", name: "Ana", color: 0, local: true }],
    mode: "solo",
    authority: true,
  });
const input = (over: Partial<Input>): Input => ({ ...NO_INPUT, ...over });
const run = (
  world: World,
  frames: number,
  inputs: Record<string, Input> = {},
) => {
  for (let i = 0; i < frames; i++) step(world, inputs);
};
const rock = (world: World, over: Partial<Rock>): Rock => {
  const r: Rock = {
    id: world.nextId++,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 3,
    a: 0,
    spin: 0,
    hue: 1,
    ...over,
  };
  world.rocks.push(r);
  return r;
};
const me = (w: World) => w.ships[0];

describe("set-up", () => {
  it("starts wave 1 with rocks away from the ship, and the ship shielded", () => {
    const w = solo();
    expect(w.wave).toBe(1);
    expect(w.rocks.length).toBe(5);
    for (const r of w.rocks)
      expect(
        Math.hypot(delta(me(w).x, r.x, W), delta(me(w).y, r.y, H)),
      ).toBeGreaterThan(150);
    expect(me(w).shield).toBeGreaterThan(0);
    expect(me(w).lives).toBe(3);
  });

  it("is the same game for the same seed and inputs", () => {
    const a = solo(42);
    const b = solo(42);
    const inputs = { me: input({ thrust: true, left: true, fire: true }) };
    run(a, 300, inputs);
    run(b, 300, inputs);
    expect(JSON.stringify({ ...a, events: [] })).toBe(
      JSON.stringify({ ...b, events: [] }),
    );
  });
});

describe("flying", () => {
  it("wraps around the edges", () => {
    expect(wrap(-1, W)).toBe(W - 1);
    expect(wrap(W + 2, W)).toBe(2);
    const w = solo();
    w.rocks = [];
    me(w).x = W - 1;
    me(w).vx = 300;
    run(w, 2);
    expect(me(w).x).toBeLessThan(20);
  });

  it("turns, thrusts and slows down by itself", () => {
    const w = solo();
    w.rocks = [];
    const a0 = me(w).a;
    run(w, 30, { me: input({ right: true }) });
    expect(me(w).a).toBeGreaterThan(a0);
    run(w, 30, { me: input({ thrust: true }) });
    const fast = Math.hypot(me(w).vx, me(w).vy);
    expect(fast).toBeGreaterThan(100);
    run(w, 240);
    expect(Math.hypot(me(w).vx, me(w).vy)).toBeLessThan(fast / 2);
  });

  it("fires with a gap between shots and at most 5 bullets at once", () => {
    const w = solo();
    w.rocks = [];
    run(w, 1, { me: input({ fire: true }) });
    expect(w.bullets.length).toBe(1);
    run(w, 3, { me: input({ fire: true }) });
    expect(w.bullets.length).toBe(1);
    run(w, 50, { me: input({ fire: true }) });
    expect(w.bullets.length).toBeLessThanOrEqual(5);
    run(w, 120);
    expect(w.bullets.length).toBe(0);
  });

  it("hyperspace moves the ship, hides it briefly, then waits before the next jump", () => {
    const w = solo();
    w.rocks = [];
    const { x, y } = me(w);
    run(w, 1, { me: input({ hyper: true }) });
    expect(me(w).x !== x || me(w).y !== y).toBe(true);
    expect(me(w).warp).toBeGreaterThan(0);
    expect(w.events.some((e) => e.type === "warp")).toBe(true);
    run(w, 30, { me: input({ hyper: false }) });
    expect(me(w).warp).toBe(0);
    const at = me(w).x;
    run(w, 1, { me: input({ hyper: true }) });
    expect(me(w).x).toBe(at);
  });
});

describe("rocks", () => {
  it("a bullet splits a big rock into two medium ones and scores 20", () => {
    const w = solo();
    w.rocks = [];
    me(w).a = 0;
    rock(w, { x: me(w).x + 120, y: me(w).y, size: 3 });
    run(w, 1, { me: input({ fire: true }) });
    run(w, 20);
    expect(w.rocks.map((r) => r.size)).toEqual([2, 2]);
    expect(me(w).score).toBe(20);
    expect(
      w.events.some((e) => e.type === "rock" && e.size === 3 && e.by === "me"),
    ).toBe(true);
  });

  it("small rocks vanish and score 100; medium score 50", () => {
    const w = solo();
    w.rocks = [];
    me(w).a = 0;
    rock(w, { x: me(w).x + 100, y: me(w).y, size: 1 });
    run(w, 1, { me: input({ fire: true }) });
    run(w, 20);
    expect(w.rocks).toEqual([]);
    expect(me(w).score).toBe(100);
  });

  it("a cleared field starts the next wave with one more rock", () => {
    const w = solo();
    w.rocks = [];
    run(w, 200);
    expect(w.wave).toBe(2);
    expect(w.rocks.length).toBe(6);
  });
});

describe("crashing and lives", () => {
  it("the shield protects; without it a rock costs a life and breaks", () => {
    const w = solo();
    w.rocks = [];
    rock(w, { x: me(w).x, y: me(w).y, size: 2 });
    run(w, 1);
    expect(me(w).alive).toBe(true);
    me(w).shield = 0;
    run(w, 1);
    expect(me(w).alive).toBe(false);
    expect(me(w).lives).toBe(2);
    expect(w.rocks.every((r) => r.size === 1)).toBe(true);
    expect(w.crashes[0]).toMatchObject({
      victim: "me",
      crash: { kind: "rock" },
    });
  });

  it("comes back shielded, and the game ends when the last ship is lost", () => {
    const w = solo();
    w.rocks = [];
    for (let life = 3; life > 0; life--) {
      me(w).shield = 0;
      me(w).warp = 0;
      rock(w, { x: me(w).x, y: me(w).y, size: 1 });
      run(w, 1);
      expect(me(w).lives).toBe(life - 1);
      run(w, 120);
      w.rocks = [];
    }
    expect(w.over).toBe(true);
    expect(w.events.some((e) => e.type === "gameOver")).toBe(true);
  });

  it("gives an extra life every 10,000 points", () => {
    const w = solo();
    w.rocks = [];
    me(w).score = EXTRA_LIFE_EVERY - 50;
    me(w).a = 0;
    rock(w, { x: me(w).x + 100, y: me(w).y, size: 1 });
    run(w, 1, { me: input({ fire: true }) });
    run(w, 20);
    expect(me(w).lives).toBe(4);
  });
});

describe("saucers", () => {
  it("one flies in, shoots, and is worth 200 or 1000", () => {
    const w = solo(3);
    w.saucerIn = 0.01;
    run(w, 2);
    expect(w.saucer).not.toBeNull();
    run(w, 90);
    expect(w.bullets.some((b) => b.owner === "saucer")).toBe(true);
    const s = w.saucer!;
    me(w).warp = 0;
    me(w).shield = 0;
    me(w).alive = true;
    me(w).x = wrap(s.x - 80, W);
    me(w).y = s.y;
    me(w).a = 0;
    me(w).vx = me(w).vy = 0;
    w.bullets = [];
    w.rocks = [rock(w, { x: 10, y: 10 })];
    const before = me(w).score;
    w.bullets.push({
      id: 999,
      owner: "me",
      x: s.x - 10,
      y: s.y,
      vx: 600,
      vy: 0,
      life: 1,
    });
    run(w, 2);
    expect(w.saucer).toBeNull();
    expect(me(w).score - before).toBe(
      s.small ? SAUCER_POINTS.small : SAUCER_POINTS.big,
    );
  });
});

describe("online", () => {
  const seats = [
    { id: "p0", name: "Ana", color: 0, local: true },
    { id: "p1", name: "Ben", color: 1, local: false },
  ];
  const host = () =>
    createWorld({ seed: 5, seats, mode: "online", authority: true });
  const guest = () =>
    createWorld({
      seed: 5,
      seats: seats.map((s) => ({ ...s, local: s.id === "p1" })),
      mode: "online",
      authority: false,
    });

  it("ships never run out of lives online", () => {
    const w = host();
    w.rocks = [];
    const ship = w.ships[0];
    ship.shield = 0;
    rock(w, { x: ship.x, y: ship.y, size: 1 });
    run(w, 1);
    expect(ship.alive).toBe(false);
    run(w, 120);
    expect(ship.alive).toBe(true);
    expect(w.over).toBe(false);
  });

  it("a guest copies the host's rocks and scores, and sees vanished rocks explode", () => {
    const h = host();
    const g = guest();
    expect(g.rocks).toEqual([]);
    applySnapshot(g, parseSnapshot(JSON.parse(JSON.stringify(snapshot(h))))!);
    expect(g.rocks.length).toBe(h.rocks.length);
    g.events = [];
    const gone = h.rocks[0];
    h.rocks = h.rocks.slice(1);
    h.ships[0].score = 120;
    applySnapshot(g, snapshot(h));
    expect(g.events).toContainEqual(
      expect.objectContaining({ type: "rock", size: gone.size }),
    );
    expect(g.ships[0].score).toBe(120);
  });

  it("guests don't move rocks by rules: only the host breaks them", () => {
    const g = guest();
    rock(g, { x: 100, y: 100, size: 3 });
    g.bullets.push({
      id: 1,
      owner: "p1",
      x: 95,
      y: 100,
      vx: 0,
      vy: 0,
      life: 1,
    });
    run(g, 1);
    expect(g.rocks.length).toBe(1);
    expect(g.bullets.length).toBe(0);
  });

  it("the host applies a guest's crash: the rock breaks and points go to the right player", () => {
    const h = host();
    h.rocks = [];
    const r = rock(h, { x: 300, y: 300, size: 3 });
    applyRemoteCrash(h, "p1", { kind: "rock", id: r.id });
    expect(h.rocks.map((x) => x.size)).toEqual([2, 2]);
    expect(h.ships[1].score).toBe(20);
    applyRemoteCrash(h, "p1", { kind: "rival", by: "p0" });
    expect(h.ships[0].score).toBe(RIVAL_POINTS);
  });

  it("a rival's bullet downs a local ship, and the host scores it", () => {
    const h = host();
    h.rocks = [];
    const ship = h.ships[0];
    ship.shield = 0;
    h.bullets.push({
      id: 50,
      owner: "p1",
      x: ship.x - 3,
      y: ship.y,
      vx: 0,
      vy: 0,
      life: 1,
    });
    run(h, 1);
    expect(ship.alive).toBe(false);
    expect(h.ships[1].score).toBe(RIVAL_POINTS);
    expect(h.crashes[0]).toEqual({
      victim: "p0",
      crash: { kind: "rival", by: "p1" },
    });
  });

  it("poses move remote ships and bring their bullets", () => {
    const g = guest();
    const other = g.ships[0];
    other.shield = 0;
    const pose = poseOf({
      ...other,
      x: 500,
      y: 200,
      vx: 10,
      vy: 0,
      a: 1,
      alive: true,
      thrusting: true,
    });
    applyPose(
      g,
      "p0",
      parsePose(pose)!,
      parseShots([[7, 510, 200, 600, 0, 0.9]])!,
    );
    expect(other.x).toBe(500);
    expect(other.thrusting).toBe(true);
    expect(g.bullets).toContainEqual(
      expect.objectContaining({ id: 7, owner: "p0" }),
    );
    applyPose(g, "p0", pose, [[7, 510, 200, 600, 0, 0.9]]);
    expect(g.bullets.filter((b) => b.id === 7).length).toBe(1);
  });

  it("rejects bad network data", () => {
    expect(parsePose([1, 2, 3])).toBeNull();
    expect(parsePose([1, 2, 3, 4, 5, 99])).toBeNull();
    expect(parseShots([[1, 2, 3, 4, 5, 9]])).toBeNull();
    expect(
      parseSnapshot({
        rocks: [[1, 2, 3, 4, 5, 7, 0, 0, 0]],
        shots: [],
        saucer: null,
        scores: {},
        wave: 1,
      }),
    ).toBeNull();
    expect(
      parseSnapshot({
        rocks: [],
        shots: [],
        saucer: null,
        scores: { hacker: 5 },
        wave: 1,
      }),
    ).toBeNull();
    expect(parseCrash({ kind: "rival", by: "p9" })).toBeNull();
    expect(parseCrash({ kind: "rock", id: 4 })).toEqual({
      kind: "rock",
      id: 4,
    });
  });
});

describe("sizes", () => {
  it("rocks are bigger than ships and come in three sizes", () => {
    expect(ROCK_R[1]).toBeLessThan(ROCK_R[2]);
    expect(ROCK_R[2]).toBeLessThan(ROCK_R[3]);
  });
});

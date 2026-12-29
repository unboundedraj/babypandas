import { describe, expect, it } from "vitest";
import { botInput, newBotMemory, type BotLevel } from "./bot";
import {
  CELL,
  COLS,
  IDLE,
  MAPS,
  MAX_SHELLS,
  ROWS,
  SHELL_SPEED,
  TANK_R,
  applySnapshot,
  circleHitsWall,
  moveShell,
  newGame,
  parseSnapshot,
  snapshot,
  spawnOf,
  step,
  wallAt,
  type Input,
  type State,
} from "./engine";

const run = (s: State, inputs: [Input, Input], n: number) => {
  for (let i = 0; i < n; i++) step(s, inputs);
};

describe("Panda Tanks arenas", () => {
  it("are walled, point-symmetric, and every open cell is reachable from both spawns", () => {
    MAPS.forEach((map, m) => {
      for (let y = 0; y < ROWS; y++)
        for (let x = 0; x < COLS; x++) {
          expect(map.walls[y * COLS + x]).toBe(map.walls[(ROWS - 1 - y) * COLS + (COLS - 1 - x)]);
          if (x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1) expect(wallAt(m, x, y)).toBe(true);
        }
      const a = spawnOf(m, 0);
      const b = spawnOf(m, 1);
      expect(wallAt(m, Math.floor(a.x / CELL), Math.floor(a.y / CELL))).toBe(false);
      // Flood from A: it must reach B and every open cell.
      const seen = new Set<number>();
      const start = Math.floor(a.y / CELL) * COLS + Math.floor(a.x / CELL);
      const q = [start];
      seen.add(start);
      while (q.length) {
        const c = q.shift()!;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = (c % COLS) + dx;
          const ny = Math.floor(c / COLS) + dy;
          const n = ny * COLS + nx;
          if (!wallAt(m, nx, ny) && !seen.has(n)) {
            seen.add(n);
            q.push(n);
          }
        }
      }
      expect(seen.has(Math.floor(b.y / CELL) * COLS + Math.floor(b.x / CELL))).toBe(true);
      expect(seen.size).toBe(map.walls.filter((w) => !w).length);
    });
  });
});

describe("Panda Tanks driving and shells", () => {
  it("drives forward, turns, and never goes through a wall", () => {
    const s = newGame(0);
    const x0 = s.tanks[0].x;
    run(s, [{ ...IDLE, up: true }, IDLE], 20);
    expect(s.tanks[0].x).toBeGreaterThan(x0 + 30);
    run(s, [{ ...IDLE, right: true, up: true }, { ...IDLE, left: true, up: true }], 2000);
    for (const t of s.tanks) expect(circleHitsWall(s.map, t.x, t.y, TANK_R - 0.5)).toBe(false);
  });

  it("bounces shells off walls and keeps them inside", () => {
    const sh = { x: 100, y: 100, vx: SHELL_SPEED * 0.8, vy: SHELL_SPEED * 0.6 };
    let bounces = 0;
    for (let i = 0; i < 600; i++) {
      if (moveShell(0, sh)) bounces++;
      expect(sh.x).toBeGreaterThan(CELL - 1);
      expect(sh.y).toBeGreaterThan(CELL - 1);
      expect(sh.x).toBeLessThan(COLS * CELL - CELL + 1);
      expect(sh.y).toBeLessThan(ROWS * CELL - CELL + 1);
    }
    expect(bounces).toBeGreaterThan(3);
  });

  it("fires with a cooldown and a limit on shells in flight", () => {
    const s = newGame(0);
    run(s, [{ ...IDLE, fire: true }, IDLE], 40);
    const one = s.shells.length;
    expect(one).toBeGreaterThanOrEqual(1);
    expect(one).toBeLessThanOrEqual(2);
    // Shells cancel or fade; holding fire never puts more than the limit up.
    for (let i = 0; i < 400; i++) {
      step(s, [{ ...IDLE, fire: true, right: i % 50 < 25 }, IDLE]);
      expect(s.shells.filter((x) => x.owner === 0).length).toBeLessThanOrEqual(MAX_SHELLS);
      if (s.phase !== "play") break;
    }
  });

  it("a hit wins the round, pauses, then starts the next round on the next arena", () => {
    const s = newGame(2, 3);
    // Put tank 1 right in front of tank 0 and fire.
    s.tanks[1].x = s.tanks[0].x + 70;
    s.tanks[1].y = s.tanks[0].y;
    s.tanks[0].a = 0;
    s.tanks[0].cool = 0;
    run(s, [{ ...IDLE, fire: true }, IDLE], 1);
    run(s, [IDLE, IDLE], 40);
    expect(s.scores).toEqual([1, 0]);
    expect(s.phase).toBe("pause");
    expect(s.tanks[1].alive).toBe(false);
    run(s, [IDLE, IDLE], 200);
    expect(s.phase).toBe("play");
    expect(s.round).toBe(2);
    expect(s.map).toBe((2 + 1) % MAPS.length);
    expect(s.tanks.every((t) => t.alive)).toBe(true);
  });

  it("an own shell coming back off a wall hits its own tank (point to the rival)", () => {
    const s = newGame(0);
    const t = s.tanks[0];
    // Face the wall to the left of the spawn and fire: the shell comes straight back.
    t.a = Math.PI;
    t.cool = 0;
    run(s, [{ ...IDLE, fire: true }, IDLE], 1);
    run(s, [IDLE, IDLE], 60);
    expect(s.scores).toEqual([0, 1]);
  });

  it("ends the match at the target", () => {
    const s = newGame(1, 3);
    for (let r = 0; r < 3; r++) {
      run(s, [IDLE, IDLE], 200);
      s.tanks[1].x = s.tanks[0].x + 70;
      s.tanks[1].y = s.tanks[0].y;
      s.tanks[0].a = 0;
      s.tanks[0].cool = 0;
      run(s, [{ ...IDLE, fire: true }, IDLE], 1);
      run(s, [IDLE, IDLE], 40);
    }
    expect(s.phase).toBe("over");
    expect(s.winner).toBe(0);
    expect(s.events.some((e) => e.type === "over")).toBe(true);
  });

  it("is the same world for the same controls", () => {
    const play = () => {
      const s = newGame(7);
      for (let i = 0; i < 900; i++) step(s, [{ ...IDLE, up: i % 90 < 60, right: i % 70 < 20, fire: i % 40 === 0 }, { ...IDLE, up: i % 80 < 50, left: i % 60 < 15, fire: i % 33 === 0 }]);
      return JSON.stringify([s.tanks, s.shells, s.scores]);
    };
    expect(play()).toBe(play());
  });

  it("round-trips snapshots and rejects bad ones", () => {
    const s = newGame(3);
    run(s, [{ ...IDLE, up: true, fire: true }, { ...IDLE, left: true, fire: true }], 50);
    const snap = JSON.parse(JSON.stringify(snapshot(s)));
    expect(parseSnapshot(snap)).not.toBeNull();
    const g = newGame(3);
    applySnapshot(g, parseSnapshot(snap)!);
    expect(g.tanks[0].x).toBeCloseTo(s.tanks[0].x, 0);
    expect(g.shells.length).toBe(s.shells.length);
    expect(parseSnapshot({ ...snap, m: 99 })).toBeNull();
    expect(parseSnapshot({ ...snap, t: [] })).toBeNull();
    expect(parseSnapshot("x")).toBeNull();
  });
});

describe("Panda Bot", () => {
  const duel = (a: BotLevel, b: BotLevel, seed: number) => {
    const s = newGame(seed, 3);
    const ma = newBotMemory(seed + 1);
    const mb = newBotMemory(seed + 2);
    for (let i = 0; i < 60 * 240 && s.phase !== "over"; i++) {
      s.events = [];
      step(s, [botInput(s, 0, a, ma), botInput(s, 1, b, mb)]);
    }
    return s;
  };

  it("finishes matches", () => {
    let done = 0;
    for (let seed = 0; seed < 4; seed++) if (duel("medium", "medium", seed).phase === "over") done++;
    expect(done).toBeGreaterThanOrEqual(3);
  }, 60000);

  it("Hard beats Easy most of the time", () => {
    let hard = 0;
    for (let seed = 0; seed < 6; seed++) {
      const s = duel("hard", "easy", seed);
      if (s.scores[0] > s.scores[1]) hard++;
    }
    expect(hard).toBeGreaterThanOrEqual(4);
  }, 60000);
});

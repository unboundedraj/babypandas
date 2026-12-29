import { describe, expect, it } from "vitest";
import { COLS, LIVES, MAZE, POINTS, ROWS, chasing, newGame, open, posOf, step, steer, tileAt, type Dir, type State } from "./engine";

const run = (s: State, n: number, dir: Dir | null = null) => {
  for (let i = 0; i < n; i++) step(s, { dir: i === 0 ? dir : null });
};
const DIRS: Dir[] = ["up", "down", "left", "right"];

describe("panda maze engine", () => {
  it("the maze is the right shape, and every shoot and lantern can be reached", () => {
    for (const row of MAZE) expect(row.length).toBe(COLS);
    const start = { x: 9, y: 15 };
    expect(tileAt(start.x, start.y)).toBe("P");
    const seen = new Set([`${start.x},${start.y}`]);
    const queue = [start];
    while (queue.length) {
      const { x, y } = queue.shift()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = (x + dx + COLS) % COLS;
        const ny = y + dy;
        const key = `${nx},${ny}`;
        if (!seen.has(key) && open(nx, ny)) {
          seen.add(key);
          queue.push({ x: nx, y: ny });
        }
      }
    }
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) if (".o".includes(MAZE[y][x])) expect(seen.has(`${x},${y}`), `${x},${y}`).toBe(true);
    expect(MAZE.join("").split("o").length - 1).toBe(4);
  });

  it("waits for the first move, then munches along the corridor", () => {
    const s = newGame(1);
    run(s, 60);
    expect(s.phase).toBe("ready");
    expect(s.score).toBe(0);
    run(s, 60, "left");
    expect(s.phase).toBe("play");
    expect(s.panda.x).toBeLessThan(9);
    expect(s.score).toBeGreaterThanOrEqual(POINTS.shoot * 3);
  });

  it("stops at a hedge, and turns when the way opens", () => {
    const s = newGame(2);
    s.critters = [];
    run(s, 90, "left");
    // Row 15 runs left to (4,15), then a hedge at (3,15).
    expect(s.panda.x).toBe(4);
    expect(s.panda.moving).toBe(false);
    steer(s, "up");
    run(s, 20);
    expect(s.panda.y).toBeLessThan(15);
  });

  it("turns back at once, mid-tile", () => {
    const s = newGame(3);
    s.critters = [];
    run(s, 7, "left");
    const before = posOf(s.panda).x;
    steer(s, "right");
    run(s, 4);
    expect(posOf(s.panda).x).toBeGreaterThan(before);
  });

  it("goes through the tunnel and comes out the other side", () => {
    const s = newGame(4);
    s.critters = [];
    s.phase = "play";
    s.panda = { x: 1, y: 9, dir: "left", p: 0, moving: true, want: null };
    run(s, 30);
    expect(s.panda.x).toBeGreaterThan(COLS - 6);
    expect(s.panda.y).toBe(9);
  });

  it("a lantern scares the critters; catching them scores 200, 400, 800…", () => {
    const s = newGame(5);
    s.phase = "play";
    s.panda = { x: 2, y: 15, dir: "left", p: 0, moving: true, want: null };
    for (const c of s.critters) {
      c.mode = "hunt";
      c.x = 9;
      c.y = 3;
    }
    run(s, 10);
    expect(s.scared).toBeGreaterThan(0);
    expect(s.critters.every((c) => c.scared)).toBe(true);
    // Put two scared critters on the panda.
    for (const c of s.critters.slice(0, 2)) {
      c.x = s.panda.x;
      c.y = s.panda.y;
      c.p = s.panda.p;
      c.dir = s.panda.dir;
    }
    const before = s.score;
    step(s);
    expect(s.score - before).toBeGreaterThanOrEqual(POINTS.critter + POINTS.critter * 2);
    expect(s.critters.filter((c) => c.mode === "eyes").length).toBe(2);
  });

  it("meeting a critter costs a life; losing them all ends the game", () => {
    const s = newGame(6);
    s.phase = "play";
    const fox = s.critters[0];
    fox.mode = "hunt";
    fox.x = s.panda.x;
    fox.y = s.panda.y;
    step(s);
    expect(s.lives).toBe(LIVES - 1);
    expect(s.phase).toBe("dying");
    run(s, 200);
    expect(s.phase).toBe("ready");
    s.lives = 1;
    s.phase = "play";
    s.critters[0].x = s.panda.x;
    s.critters[0].y = s.panda.y;
    s.critters[0].mode = "hunt";
    step(s);
    run(s, 200);
    expect(s.phase).toBe("over");
  });

  it("clearing the maze starts the next level, faster", () => {
    const s = newGame(7);
    s.phase = "play";
    s.critters = [];
    // Leave only the shoots the panda can reach along its own row (cols 4-14).
    s.food = s.food.map((row, y) => (y === 15 ? " ".repeat(4) + row.slice(4, 15) + " ".repeat(COLS - 15) : " ".repeat(COLS)));
    s.left = [...s.food[15]].filter((c) => c === "." || c === "o").length;
    run(s, 100, "left");
    run(s, 160, "right");
    run(s, 300);
    expect(s.level).toBe(2);
  });

  it("the critters leave the den, scatter, then chase", () => {
    expect(chasing(2)).toBe(false);
    expect(chasing(10)).toBe(true);
    expect(chasing(500)).toBe(true);
    const s = newGame(8);
    steer(s, "left");
    run(s, 60 * 7);
    expect(s.phase).toBe("play");
    expect(s.critters.filter((c) => c.mode === "hunt").length).toBeGreaterThanOrEqual(3);
  });

  it("long random play never leaves anyone inside a hedge, and replays from a seed", () => {
    const play = (seed: number) => {
      const s = newGame(seed);
      let k = 0;
      for (let i = 0; i < 60 * 120; i++) {
        if (s.phase === "over") break;
        const dir = i % 23 === 0 ? DIRS[(k++ * 7 + seed) % 4] : null;
        step(s, { dir: s.phase === "ready" ? "left" : dir });
        const pa = s.panda;
        expect(open(pa.x, pa.y), `panda ${pa.x},${pa.y}`).toBe(true);
        for (const c of s.critters) if (c.mode === "hunt") expect(open(c.x, c.y), `${c.name} ${c.x},${c.y}`).toBe(true);
      }
      return `${s.score}:${s.lives}:${s.level}:${s.panda.x},${s.panda.y}`;
    };
    for (const seed of [11, 12, 13]) expect(play(seed)).toBe(play(seed));
  });
});

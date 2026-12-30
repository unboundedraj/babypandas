import { describe, expect, it } from "vitest";
import { COLS, MAPS, PESTS, ROWS, START_COINS, START_LIVES, TOWERS, WAVES, build, canBuild, newGame, pathOf, pointAt, sell, sellValue, sendWave, starsFor, step, upgrade, upgradeCost, waveOf, type PestKind, type State, type TowerKind } from "./engine";

const runWave = (s: State) => {
  for (let i = 0; i < 60 * 600 && s.phase === "wave"; i++) step(s);
};
const addPest = (s: State, kind: PestKind, d: number, hp = 10_000) => {
  const [x, y] = pointAt(s.map, d);
  s.pests.push({ id: s.nextId++, kind, hp, max: hp, d, slow: 0, slowT: 0, x, y });
};
/** Grass tiles ordered by how much path an archer there would cover. */
function bestSpots(s: State, range: number) {
  const out: { x: number; y: number; cover: number }[] = [];
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      if (!canBuild(s, x, y)) continue;
      let cover = 0;
      for (const c of pathOf(s.map).cells) {
        const [px, py] = c.split(",").map(Number);
        if (Math.hypot(px - x, py - y) <= range) cover++;
      }
      out.push({ x, y, cover });
    }
  return out.sort((a, b) => b.cover - a.cover);
}
/** A plain strategy: build a mix of towers on the busiest spots, then upgrade. */
function playOut(map: number, seed = 3) {
  const s = newGame(map, seed);
  const order: TowerKind[] = ["archer", "archer", "mortar", "frost", "archer", "gong", "mortar", "archer", "gong", "frost", "mortar", "gong"];
  let k = 0;
  while (s.phase === "build") {
    for (let guard = 0; guard < 40; guard++) {
      const kind = order[k % order.length];
      if (k < order.length && s.coins >= TOWERS[kind].levels[0].cost) {
        const spot = bestSpots(s, TOWERS[kind].levels[0].range)[0];
        if (spot && build(s, kind, spot.x, spot.y)) {
          k++;
          continue;
        }
      }
      const up = s.towers.filter((t) => upgradeCost(t) !== null).sort((a, b) => upgradeCost(a)! - upgradeCost(b)!)[0];
      if (up && s.coins >= upgradeCost(up)! && (k >= order.length || s.coins - upgradeCost(up)! >= 0)) {
        if (k < order.length && s.coins < TOWERS[order[k % order.length]].levels[0].cost + upgradeCost(up)!) break;
        upgrade(s, up.id);
        continue;
      }
      break;
    }
    sendWave(s);
    runWave(s);
  }
  return s;
}

describe("Bamboo Defense engine", () => {
  it("every map's path runs from the edge, stays on the board and avoids the rocks", () => {
    MAPS.forEach((m, i) => {
      const p = pathOf(i);
      expect(p.length).toBeGreaterThan(15);
      for (const [x, y] of m.blocked) expect(p.cells.has(`${x},${y}`), `${m.name} ${x},${y}`).toBe(false);
      const [sx] = pointAt(i, 0);
      expect(sx).toBeLessThan(0.5);
    });
  });

  it("towers go on grass only, cost coins, and never on a tower", () => {
    const s = newGame(0);
    const [px, py] = [...pathOf(0).cells][3].split(",").map(Number);
    expect(build(s, "archer", px, py)).toBe(false);
    const [bx, by] = MAPS[0].blocked[0];
    expect(build(s, "archer", bx, by)).toBe(false);
    expect(build(s, "archer", 0, 0)).toBe(true);
    expect(s.coins).toBe(START_COINS - TOWERS.archer.levels[0].cost);
    expect(build(s, "frost", 0, 0)).toBe(false);
    s.coins = 10;
    expect(build(s, "gong", 1, 0)).toBe(false);
  });

  it("upgrades raise the level and selling refunds most of the cost", () => {
    const s = newGame(0);
    build(s, "archer", 0, 0);
    s.coins = 1000;
    const t = s.towers[0];
    expect(upgrade(s, t.id)).toBe(true);
    expect(upgrade(s, t.id)).toBe(true);
    expect(upgrade(s, t.id)).toBe(false);
    expect(t.level).toBe(2);
    const spent = 50 + 60 + 100;
    expect(sellValue(t)).toBe(Math.floor(spent * 0.7));
    const before = s.coins;
    sell(s, t.id);
    expect(s.coins).toBe(before + Math.floor(spent * 0.7));
    expect(s.towers.length).toBe(0);
  });

  it("an archer shoots a pest in range and the kill pays", () => {
    const s = newGame(0);
    const [x, y] = pointAt(0, 3);
    build(s, "archer", Math.floor(x), Math.floor(y) - 1);
    s.phase = "wave";
    s.queue = [];
    addPest(s, "beetle", 3, 10);
    const coins = s.coins;
    for (let i = 0; i < 120 && s.pests.length; i++) step(s);
    expect(s.kills).toBe(1);
    expect(s.coins).toBeGreaterThanOrEqual(coins + PESTS.beetle.reward);
  });

  it("mortars can't hit a crow, archers can", () => {
    const s = newGame(0);
    const [x, y] = pointAt(0, 4);
    build(s, "mortar", Math.floor(x), Math.floor(y) - 1);
    s.phase = "wave";
    s.queue = [];
    addPest(s, "crow", 4, 30);
    for (let i = 0; i < 90; i++) step(s);
    expect(s.pests[0]?.hp).toBe(30);
  });

  it("a frost lantern slows pests in range", () => {
    const s = newGame(0);
    const [x, y] = pointAt(0, 3);
    s.coins = 1000;
    build(s, "frost", Math.floor(x), Math.floor(y) - 1);
    s.phase = "wave";
    s.queue = [];
    addPest(s, "beetle", 3);
    step(s);
    step(s);
    expect(s.pests[0].slow).toBeGreaterThan(0);
    const d0 = s.pests[0].d;
    for (let i = 0; i < 30; i++) step(s);
    expect(s.pests[0].d - d0).toBeLessThan(PESTS.beetle.speed * 0.5 * 0.9);
  });

  it("a thunder gong hits several pests at once", () => {
    const s = newGame(0);
    const [x, y] = pointAt(0, 3);
    s.coins = 1000;
    build(s, "gong", Math.floor(x), Math.floor(y) - 1);
    s.phase = "wave";
    s.queue = [];
    addPest(s, "beetle", 3);
    addPest(s, "beetle", 3.5);
    addPest(s, "beetle", 4);
    step(s);
    expect(s.pests.filter((p) => p.hp < p.max).length).toBe(3);
  });

  it("a pest that reaches the grove costs lives", () => {
    const s = newGame(0);
    s.phase = "wave";
    s.queue = [];
    addPest(s, "boar", pathOf(0).length - 0.01, 100);
    step(s);
    expect(s.lives).toBe(START_LIVES - PESTS.boar.lives);
  });

  it("waves grow, with bosses on waves 10 and 15", () => {
    expect(waveOf(5).length).toBeGreaterThan(waveOf(1).length);
    expect(waveOf(10).some(([k]) => k === "badger")).toBe(true);
    expect(waveOf(15).filter(([k]) => k === "badger").length).toBe(2);
    expect(waveOf(9).some(([k]) => k === "badger")).toBe(false);
  });

  it("with no towers the grove falls", () => {
    const s = newGame(0);
    while (s.phase === "build") {
      sendWave(s);
      runWave(s);
    }
    expect(s.phase).toBe("lost");
  });

  it("three archers and no upgrades are not enough", () => {
    const s = newGame(0);
    for (const spot of bestSpots(s, 2.6).slice(0, 3)) build(s, "archer", spot.x, spot.y);
    while (s.phase === "build") {
      sendWave(s);
      runWave(s);
    }
    expect(s.phase).toBe("lost");
  });

  it("a plain strategy saves the grove on every map", () => {
    MAPS.forEach((m, i) => {
      const s = playOut(i);
      expect(s.phase, `${m.name}: wave ${s.wave}, lives ${s.lives}`).toBe("won");
      expect(s.wave).toBe(WAVES);
      expect(starsFor(s.lives)).toBeGreaterThanOrEqual(1);
    });
  }, 120000);
});

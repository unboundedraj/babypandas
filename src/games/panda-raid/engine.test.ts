import { describe, expect, it } from "vitest";
import { BATTLE_TIME, BUILDINGS, LEVEL_COUNT, N, STEP, TROOP_ORDER, armyFor, buildFort, canDeploy, deploy, distTo, newBattle, step, surrender, type State } from "./engine";

const run = (s: State, seconds: number) => {
  for (let i = 0; i < seconds / STEP && s.phase !== "over"; i++) step(s);
};
/** Drops a troop of each kind remaining all round the edge. */
const flood = (s: State) => {
  let i = 0;
  for (const kind of TROOP_ORDER)
    while (s.army[kind] > 0) {
      const a = (i++ / 30) * Math.PI * 2;
      const ok = deploy(s, kind, N / 2 + Math.cos(a) * 9.3, N / 2 + Math.sin(a) * 9.3);
      if (!ok) break;
    }
};

describe("Panda Raid forts", () => {
  it("every fort has a town hall, defences, no overlaps, and stays inside the field", () => {
    for (let l = 1; l <= LEVEL_COUNT; l++) {
      const f = buildFort(l);
      expect(f.filter((b) => b.kind === "hall")).toHaveLength(1);
      expect(f.filter((b) => b.kind === "cannon" || b.kind === "tower" || b.kind === "mortar").length).toBeGreaterThanOrEqual(2);
      const seen = new Set<string>();
      for (const b of f) {
        const size = BUILDINGS[b.kind].size;
        for (let dy = 0; dy < size; dy++)
          for (let dx = 0; dx < size; dx++) {
            const k = `${b.x + dx},${b.y + dy}`;
            expect(seen.has(k)).toBe(false);
            seen.add(k);
            expect(b.x + dx).toBeGreaterThanOrEqual(3);
            expect(b.x + dx).toBeLessThan(N - 3);
          }
      }
      if (l >= 2) expect(f.some((b) => b.kind === "wall")).toBe(true);
    }
    expect(buildFort(5)).toEqual(buildFort(5));
  });

  it("later forts are tougher and come with a bigger army", () => {
    const def = (l: number) => buildFort(l).filter((b) => b.kind === "cannon" || b.kind === "tower" || b.kind === "mortar").length;
    expect(def(12)).toBeGreaterThan(def(1));
    const a1 = armyFor(1);
    const a12 = armyFor(12);
    expect(a12.warrior + a12.archer + a12.giant).toBeGreaterThan(a1.warrior + a1.archer + a1.giant);
  });
});

describe("Panda Raid battles", () => {
  it("only lets you deploy away from buildings, and starts the clock on the first drop", () => {
    const s = newBattle(1);
    const hall = s.buildings.find((b) => b.kind === "hall")!;
    expect(canDeploy(s, hall.x + 1, hall.y + 1)).toBe(false);
    expect(canDeploy(s, 0.8, 0.8)).toBe(true);
    expect(s.phase).toBe("ready");
    expect(deploy(s, "warrior", 0.8, 0.8)).toBe(true);
    expect(s.phase).toBe("battle");
    expect(s.army.warrior).toBe(armyFor(1).warrior - 1);
    s.army.giant = 0;
    expect(deploy(s, "giant", 1, 1)).toBe(false);
  });

  it("troops walk to a building and damage it; defences shoot back", () => {
    const s = newBattle(1);
    deploy(s, "warrior", 0.8, 10);
    run(s, 12);
    expect(s.buildings.some((b) => b.hp < b.max)).toBe(true);
    expect(s.events.length).toBeGreaterThan(0);
    const s2 = newBattle(1);
    for (let i = 0; i < 3; i++) deploy(s2, "archer", 1 + i * 0.3, 1);
    let shot = false;
    for (let i = 0; i < 40 / STEP && s2.phase === "battle"; i++) {
      step(s2);
      if (s2.events.some((e) => e.type === "shoot")) shot = true;
      s2.events = [];
    }
    expect(shot).toBe(true);
  });

  it("a full army wins stars on the first fort, and the stars follow the rules", () => {
    const s = newBattle(1);
    flood(s);
    run(s, BATTLE_TIME);
    expect(s.phase).toBe("over");
    expect(s.stars).toBeGreaterThanOrEqual(2);
    expect(s.percent >= 50).toBe(s.stars >= 1);
    if (s.percent >= 100) expect(s.stars).toBe(3);
  });

  it("big pandas go for the defences, firecrackers for the walls", () => {
    const s = newBattle(5);
    deploy(s, "giant", 0.8, 10);
    deploy(s, "firecracker", N - 0.8, 10);
    run(s, 0.2);
    const giant = s.troops.find((t) => t.kind === "giant")!;
    const fire = s.troops.find((t) => t.kind === "firecracker")!;
    const gt = s.buildings.find((b) => b.id === giant.target)!;
    const ft = s.buildings.find((b) => b.id === fire.target)!;
    expect(["cannon", "tower", "mortar"]).toContain(gt.kind);
    expect(ft.kind).toBe("wall");
  });

  it("troops get through walls (round them or by breaking them)", () => {
    const s = newBattle(6);
    for (let i = 0; i < 12; i++) deploy(s, "warrior", 0.8, 4 + i);
    run(s, 60);
    const hall = s.buildings.find((b) => b.kind === "hall")!;
    const near = s.troops.some((t) => distTo(hall, t.x, t.y) < 2) || hall.hp < hall.max || s.buildings.some((b) => b.kind === "wall" && b.hp < b.max);
    expect(near).toBe(true);
  });

  it("ends when the time runs out or the army is gone; surrender keeps the stars", () => {
    const s = newBattle(3);
    deploy(s, "archer", 0.8, 0.8);
    run(s, BATTLE_TIME + 1);
    expect(s.phase).toBe("over");
    const t = newBattle(2);
    deploy(t, "warrior", 0.8, 0.8);
    surrender(t);
    expect(t.phase).toBe("over");
  });
});

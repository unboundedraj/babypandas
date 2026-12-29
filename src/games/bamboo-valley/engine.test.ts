import { describe, expect, it } from "vitest";
import type { Player } from "../types";
import { graphFor } from "./board-graph";
import {
  COSTS,
  WIN,
  bvEngine as engine,
  canHut,
  canPath,
  longestPath,
  piecesLeft,
  points,
  rateFor,
  resIndex,
  total,
  victims,
  type BvMove,
  type BvState,
  type Hand,
} from "./engine";

const players = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, color: "player-1" }));
const start = (n = 3) => engine.setup(players(n), { firstSeat: 0, seed: 20261230 } as Parameters<typeof engine.setup>[1]);
const id = (seat: number) => `p${seat + 1}`;
function apply(s: BvState, seat: number, m: BvMove) {
  expect(engine.isValidMove(s, m, id(seat)), JSON.stringify(m)).toBe(true);
  return engine.applyMove(s, m, id(seat));
}
const rich: Hand = [9, 9, 9, 9, 9];

/** Plays the whole setup: each player's huts on the first legal corners, paths beside them. */
function setUp(n = 3): BvState {
  let s = start(n);
  const g = graphFor(s.size);
  while (s.phase === "setup") {
    const seat = s.order[s.step];
    const v = g.verts.findIndex((_, i) => canHut(s, seat, i));
    s = apply(s, seat, { type: "place", v });
    const e = g.edges.findIndex((_, i) => canPath(s, seat, i));
    s = apply(s, seat, { type: "path", e });
  }
  return s;
}
/** Main phase for seat 0 with a rich hand. */
const main = (s: BvState): BvState => ({ ...s, phase: "main", turn: 0, hands: s.hands.map(() => rich.slice() as Hand), dice: [3, 4] });

describe("the valley", () => {
  it("has 19 hexes for up to 4 players and 30 for 5 or 6, each corner shared properly", () => {
    const small = graphFor("small");
    const large = graphFor("large");
    expect(small.hexes).toHaveLength(19);
    expect(small.verts).toHaveLength(54);
    expect(small.edges).toHaveLength(72);
    expect(small.coast).toHaveLength(30);
    expect(large.hexes).toHaveLength(30);
    for (const g of [small, large]) for (const hs of g.vertHexes) expect(hs.length).toBeGreaterThanOrEqual(1);
    expect(start(4).size).toBe("small");
    expect(start(5).size).toBe("large");
  });

  it("deals the right tiles and numbers, with no 6 or 8 side by side", () => {
    for (const n of [3, 6]) {
      const s = start(n);
      const g = graphFor(s.size);
      expect(s.hexes.filter((h) => h.terrain === "desert").length).toBe(n >= 5 ? 2 : 1);
      expect(s.hexes.every((h) => (h.terrain === "desert") === (h.num === 0))).toBe(true);
      const hot = s.hexes.map((h, i) => (h.num === 6 || h.num === 8 ? i : -1)).filter((i) => i >= 0);
      for (const a of hot) for (const b of hot) if (a < b) expect(g.hexVerts[a].some((v) => g.hexVerts[b].includes(v))).toBe(false);
      expect(s.harbors).toHaveLength(n >= 5 ? 11 : 9);
      expect(new Set(s.harbors.map((h) => h.edge)).size).toBe(s.harbors.length);
      expect(s.raccoon).toBe(s.hexes.findIndex((h) => h.terrain === "desert"));
    }
  });
});

describe("setting up", () => {
  it("goes in snake order, with a path after each hut", () => {
    const s = start(3);
    expect(s.order).toEqual([0, 1, 2, 2, 1, 0]);
    const done = setUp(3);
    expect(done.phase).toBe("roll");
    expect(done.turn).toBe(0);
    expect(done.buildings).toHaveLength(6);
    expect(done.paths.filter((p) => p >= 0)).toHaveLength(6);
  });

  it("keeps huts apart and pays the second hut's neighbours", () => {
    let s = start(2);
    const g = graphFor(s.size);
    const v = g.vertHexes.findIndex((hs) => hs.length === 3 && hs.every((h) => s.hexes[h].terrain !== "desert"));
    s = apply(s, 0, { type: "place", v });
    expect(engine.isValidMove(s, { type: "place", v: g.vertNeighbors[v][0] }, "p1")).toBe(false);
    expect(total(s.hands[0])).toBe(0);
    const far = g.edges.findIndex(([a, b]) => a !== v && b !== v);
    expect(engine.isValidMove(s, { type: "path", e: far }, "p1")).toBe(false);
    s = apply(s, 0, { type: "path", e: g.vertEdges[v][0] });
    // Ben's two huts, then Ana's second, which pays.
    for (const seat of [1, 1]) {
      const u = g.verts.findIndex((_, i) => canHut(s, seat, i));
      s = apply(s, seat, { type: "place", v: u });
      s = apply(s, seat, { type: "path", e: g.edges.findIndex((_, i) => canPath(s, seat, i)) });
    }
    const second = g.vertHexes.findIndex((hs, i) => canHut(s, 0, i) && hs.length === 3 && hs.every((h) => s.hexes[h].terrain !== "desert"));
    s = apply(s, 0, { type: "place", v: second });
    expect(total(s.hands[0])).toBe(3);
  });
});

describe("rolling", () => {
  it("pays huts and pagodas next to the rolled number, but not under the raccoon", () => {
    const s0 = setUp(3);
    const g = graphFor(s0.size);
    const hex = s0.hexes.findIndex((h) => h.num === 8);
    const corner = g.hexVerts[hex][0];
    const s: BvState = { ...s0, buildings: [{ v: corner, seat: 1, pagoda: true }], hands: s0.hands.map(() => [0, 0, 0, 0, 0]), raccoon: s0.hexes.findIndex((h) => h.terrain === "desert") };
    // Try seeds until the dice make 8.
    let rolled: BvState | null = null;
    for (let seed = 1; seed < 500 && !rolled; seed++) {
      const r = engine.applyMove({ ...s, seed }, { type: "roll" }, "p1");
      if (r.dice![0] + r.dice![1] === 8) rolled = r;
    }
    const res = resIndex(s.hexes[hex].terrain as never);
    expect(rolled!.hands[1][res]).toBeGreaterThanOrEqual(2);
    expect(rolled!.phase).toBe("main");
    let blocked: BvState | null = null;
    for (let seed = 1; seed < 500 && !blocked; seed++) {
      const r = engine.applyMove({ ...s, seed, raccoon: hex }, { type: "roll" }, "p1");
      if (r.dice![0] + r.dice![1] === 8) blocked = r;
    }
    expect(blocked!.hands[1][res]).toBe(0);
  });

  it("on a 7: big hands give half back, then the raccoon moves and steals", () => {
    const s0 = setUp(3);
    let s: BvState = { ...s0, hands: [[2, 2, 2, 2, 1], [1, 0, 0, 0, 0], [0, 0, 0, 0, 0]] };
    for (let seed = 1; seed < 500; seed++) {
      const r = engine.applyMove({ ...s, seed }, { type: "roll" }, "p1");
      if (r.dice![0] + r.dice![1] === 7) {
        s = r;
        break;
      }
    }
    expect(s.phase).toBe("discard");
    expect(s.owe).toEqual([4, 0, 0]);
    expect(engine.isValidMove(s, { type: "discard", hand: [2, 2, 0, 0, 0] }, "p2")).toBe(false);
    expect(engine.isValidMove(s, { type: "discard", hand: [3, 1, 0, 0, 0] }, "p1")).toBe(false);
    s = apply(s, 0, { type: "discard", hand: [2, 2, 0, 0, 0] });
    expect(s.phase).toBe("raccoon");
    expect(engine.isValidMove(s, { type: "raccoon", hex: s.raccoon }, "p1")).toBe(false);
    const g = graphFor(s.size);
    const benHut = s.buildings.find((b) => b.seat === 1)!;
    const hex = g.vertHexes[benHut.v].find((h) => h !== s.raccoon && !g.hexVerts[h].some((v) => s.buildings.some((b) => b.v === v && b.seat === 2)))!;
    s = apply(s, 0, { type: "raccoon", hex });
    // Ben's only card (bamboo) went to Ana.
    expect(s.hands[1]).toEqual([0, 0, 0, 0, 0]);
    expect(s.hands[0]).toEqual([1, 0, 2, 2, 1]);
    expect(s.last).toEqual({ kind: "steal", by: 0, from: 1 });
    expect(s.phase).toBe("main");
  });
});

describe("building and points", () => {
  it("builds paths, huts and pagodas where allowed, and pays for them", () => {
    let s = main(setUp(2));
    const g = graphFor(s.size);
    const e = g.edges.findIndex((_, i) => canPath(s, 0, i));
    s = apply(s, 0, { type: "build", what: "path", at: e });
    expect(s.hands[0]).toEqual([8, 8, 9, 9, 9]);
    const mine = s.buildings.find((b) => b.seat === 0)!;
    s = apply(s, 0, { type: "build", what: "pagoda", at: mine.v });
    expect(engine.isValidMove(s, { type: "build", what: "pagoda", at: mine.v }, "p1")).toBe(false);
    const theirs = s.buildings.find((b) => b.seat === 1)!;
    expect(engine.isValidMove(s, { type: "build", what: "pagoda", at: theirs.v }, "p1")).toBe(false);
    expect(points(s, 0)).toBe(3);
  });

  it("works out the longest path, broken by a rival's hut", () => {
    const s = setUp(2);
    const g = graphFor(s.size);
    // A run of 6 path pieces along a chain of corners.
    // Walk away from the start so the run doesn't curl round one tile.
    const far = (v: number) => (g.verts[v].x - g.verts[0].x) ** 2 + (g.verts[v].y - g.verts[0].y) ** 2;
    const chain = [0];
    while (chain.length < 7) chain.push(g.vertNeighbors[chain.at(-1)!].filter((u) => !chain.includes(u)).sort((a, b) => far(b) - far(a))[0]);
    const paths = g.edges.map(() => -1);
    for (let i = 0; i < 6; i++) paths[g.vertEdges[chain[i]].find((e) => g.edges[e].includes(chain[i + 1]))!] = 0;
    const run: BvState = { ...s, buildings: [], paths };
    expect(longestPath(run, 0)).toBe(6);
    expect(longestPath({ ...run, buildings: [{ v: chain[3], seat: 1, pagoda: false }] }, 0)).toBe(3);
  });

  it("gives Longest Path and Biggest Patrol, and ends the game at 10 points on your turn", () => {
    let s = main(setUp(2));
    s = { ...s, cards: [["guard", "guard", "guard", "lantern"], []], guards: [2, 0] };
    s = apply(s, 0, { type: "play", card: "guard" });
    expect(s.army).toEqual({ seat: 0, size: 3 });
    expect(s.phase).toBe("raccoon");
    const g = graphFor(s.size);
    const near = { ...s, buildings: [...s.buildings, ...[0, 1, 2].map((k) => ({ v: g.verts.findIndex((_, i) => canHut({ ...s, phase: "setup" }, 0, i) && i > 10 * (k + 1)), seat: 0, pagoda: true }))] };
    expect(points(near, 0)).toBeGreaterThanOrEqual(WIN);
    const ended = apply(near, 0, { type: "raccoon", hex: (s.raccoon + 1) % s.hexes.length });
    expect(engine.getResult(ended.phase === "steal" ? apply(ended, 0, { type: "steal", from: 1 }) : ended)).toEqual({ status: "win", winners: ["p1"] });
  });
});

describe("cards and trades", () => {
  it("buys a card that can't be played the same turn, then plays one a turn", () => {
    let s = main(setUp(2));
    s = apply(s, 0, { type: "buy" });
    expect(s.hands[0]).toEqual([9, 9, 8, 8, 8]);
    const card = s.fresh[0][0];
    expect(engine.isValidMove(s, { type: "play", card: "builders" }, "p1")).toBe(card === "builders" ? false : false);
    s = { ...s, cards: [["builders", "harvest"], []] };
    s = apply(s, 0, { type: "play", card: "builders" });
    expect(s.freePaths).toBe(2);
    expect(engine.isValidMove(s, { type: "play", card: "harvest", take: ["tea", "tea"] }, "p1")).toBe(false);
    const g = graphFor(s.size);
    const e = g.edges.findIndex((_, i) => canPath(s, 0, i));
    s = apply(s, 0, { type: "build", what: "path", at: e });
    expect(s.hands[0]).toEqual([9, 9, 8, 8, 8]);
    s = apply(s, 0, { type: "end" });
    expect(s.cards[0]).toContain(card);
    expect(s.freePaths).toBe(0);
  });

  it("takes every card of one kind with Market Day, and two from the bank with Harvest", () => {
    let s = { ...main(setUp(3)), cards: [["market"], [], []] as BvState["cards"] };
    s = { ...s, hands: [[0, 0, 0, 0, 0], [0, 0, 3, 0, 0], [1, 0, 2, 0, 0]] };
    s = apply(s, 0, { type: "play", card: "market", res: "tea" });
    expect(s.hands.map((h) => h[2])).toEqual([5, 0, 0]);
    let t = { ...main(setUp(2)), cards: [["harvest"], []] as BvState["cards"] };
    const bank = t.bank.slice();
    t = apply(t, 0, { type: "play", card: "harvest", take: ["stone", "rice"] });
    expect(t.bank[4]).toBe(bank[4] - 1);
    expect(t.hands[0]).toEqual([9, 9, 9, 10, 10]);
  });

  it("trades with the bank at 4:1, or better at a harbour", () => {
    let s = main(setUp(2));
    s = { ...s, hands: [[4, 0, 0, 0, 0], [0, 0, 0, 0, 0]] };
    expect(rateFor(s, 0, "bamboo")).toBeLessThanOrEqual(4);
    const harbourRate = rateFor(s, 0, "bamboo");
    s = apply(s, 0, { type: "bank", give: "bamboo", get: "stone" });
    expect(s.hands[0]).toEqual([4 - harbourRate, 0, 0, 0, 1]);
    const g = graphFor(s.size);
    const port = s.harbors.find((h) => h.kind === "bamboo")!;
    const onPort: BvState = { ...s, buildings: [...s.buildings, { v: g.edges[port.edge][0], seat: 0, pagoda: false }] };
    expect(rateFor(onPort, 0, "bamboo")).toBe(2);
  });

  it("offers a trade that the other player answers", () => {
    let s = main(setUp(3));
    s = { ...s, hands: [[2, 0, 0, 0, 0], [0, 0, 0, 1, 0], [0, 0, 0, 0, 0]] };
    expect(engine.isValidMove(s, { type: "offer", to: 1, give: [3, 0, 0, 0, 0], get: [0, 0, 0, 1, 0] }, "p1")).toBe(false);
    s = apply(s, 0, { type: "offer", to: 1, give: [2, 0, 0, 0, 0], get: [0, 0, 0, 1, 0] });
    expect(engine.currentPlayer(s)).toBe("p2");
    expect(engine.isValidMove(s, { type: "end" }, "p1")).toBe(false);
    const no = apply(s, 1, { type: "reply", accept: false });
    expect(no.hands[0]).toEqual([2, 0, 0, 0, 0]);
    expect(engine.currentPlayer(no)).toBe("p1");
    const yes = apply(s, 1, { type: "reply", accept: true });
    expect(yes.hands[0]).toEqual([0, 0, 0, 1, 0]);
    expect(yes.hands[1]).toEqual([2, 0, 0, 0, 0]);
  });
});

describe("turns", () => {
  it("passes the turn round, without changing the old state", () => {
    const s = main(setUp(3));
    const before = JSON.stringify(s);
    const next = apply(s, 0, { type: "end" });
    expect(JSON.stringify(s)).toBe(before);
    expect(next.turn).toBe(1);
    expect(next.phase).toBe("roll");
    expect(engine.isValidMove(next, { type: "end" }, "p2")).toBe(false);
    expect(engine.isValidMove(next, { type: "roll" }, "p1")).toBe(false);
  });

  it("with 5 or 6, lets the others build in turn before the next roll, without trading", () => {
    let s = main(setUp(5));
    s = apply(s, 0, { type: "end" });
    expect(s.phase).toBe("extra");
    expect(s.extra).toEqual([1, 2, 3, 4]);
    expect(engine.currentPlayer(s)).toBe("p2");
    expect(engine.isValidMove(s, { type: "bank", give: "bamboo", get: "clay" }, "p2")).toBe(false);
    expect(engine.isValidMove(s, { type: "buy" }, "p2")).toBe(true);
    for (const seat of [1, 2, 3, 4]) s = apply(s, seat, { type: "end" });
    expect(s.phase).toBe("roll");
    expect(s.turn).toBe(1);
  });

  it("hides others' hands, cards, the deck and the seed", () => {
    const s = { ...main(setUp(3)), cards: [["lantern"], ["market"], []] as BvState["cards"] };
    const v = engine.viewFor!(s, "p1");
    expect(v.hands[0]).toEqual(rich);
    expect(v.hands[1]).toEqual([total(rich), 0, 0, 0, 0]);
    expect(v.cards[1]).toEqual(["guard"]);
    expect(v.seed).toBe(0);
    expect(new Set(v.deck).size).toBeLessThanOrEqual(1);
    expect(COSTS.pagoda).toEqual([0, 0, 0, 2, 3]);
  });

  it("plays whole random games to the end without breaking a rule", () => {
    for (let game = 0; game < 5; game++) {
      const n = 2 + game;
      let s = setUp(n);
      let i = 0;
      for (; i < 20000 && s.phase !== "over"; i++) s = randomMove(s);
      if (process.env.BV_LOG) {
        const g = graphFor(s.size);
        process.stdout.write(`${n} players: ${i} moves, points ${s.players.map((_, k) => points(s, k)).join("/")} bank ${s.bank} deck ${s.deck.length}\n`);
        s.players.forEach((_, k) => process.stdout.write(`  seat ${k}: hand ${s.hands[k]} pieces ${JSON.stringify(piecesLeft(s, k))} hut spots ${g.verts.filter((_, v) => canHut({ ...s, phase: "main" }, k, v)).length} path spots ${g.edges.filter((_, e) => canPath({ ...s, phase: "main" }, k, e)).length} longest ${longestPath(s, k)} guards ${s.guards[k]} cards ${s.cards[k]}\n`));
      }
      expect(s.phase).toBe("over");
      expect(points(s, s.winner!)).toBeGreaterThanOrEqual(WIN);
    }
  }, 60_000);
});

/** A random legal move for whoever must act (prefers building, so games end). */
function randomMove(s: BvState): BvState {
  const who = s.players.findIndex((p) => engine.canAct!(s, p));
  const g = graphFor(s.size);
  const opts: BvMove[] = [];
  const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  if (s.phase === "roll") opts.push({ type: "roll" });
  if (s.phase === "discard") {
    const h = s.hands[who].slice() as Hand;
    const give: Hand = [0, 0, 0, 0, 0];
    for (let k = 0; k < s.owe[who]; k++) {
      const r = h.findIndex((n) => n > 0);
      h[r]--;
      give[r]++;
    }
    opts.push({ type: "discard", hand: give });
  }
  if (s.phase === "raccoon") opts.push({ type: "raccoon", hex: (s.raccoon + 1 + Math.floor(Math.random() * (s.hexes.length - 1))) % s.hexes.length });
  if (s.phase === "steal") opts.push({ type: "steal", from: pick(victims(s, s.raccoon, who)) });
  if (s.phase === "respond") opts.push({ type: "reply", accept: Math.random() < 0.5 });
  if (s.phase === "main" || s.phase === "extra") {
    const all: BvMove[] = [
      ...g.verts.map((_, v) => ({ type: "build", what: "pagoda", at: v }) as BvMove),
      ...g.verts.map((_, v) => ({ type: "build", what: "hut", at: v }) as BvMove),
      ...g.edges.map((_, e) => ({ type: "build", what: "path", at: e }) as BvMove),
      { type: "buy" },
      ...(["guard", "builders"] as const).map((card) => ({ type: "play", card }) as BvMove),
      { type: "play", card: "harvest", take: ["rice", "stone"] },
      { type: "play", card: "market", res: "stone" },
      ...(["bamboo", "clay", "tea", "rice", "stone"] as const).flatMap((give) => (["bamboo", "clay", "tea", "rice", "stone"] as const).map((get) => ({ type: "bank", give, get }) as BvMove)),
      { type: "offer", to: (who + 1) % s.players.length, give: [1, 0, 0, 0, 0], get: [0, 0, 0, 0, 1] },
    ];
    const legal = all.filter((m) => engine.isValidMove(s, m, s.players[who]));
    const builds = legal.filter((m) => m.type === "build" || m.type === "buy");
    if (builds.length) opts.push(pick(builds));
    else if (legal.length && Math.random() < 0.7) opts.push(pick(legal));
    else opts.push({ type: "end" });
  }
  const move = opts[0];
  expect(engine.isValidMove(s, move, s.players[who]), `${s.phase} ${JSON.stringify(move)}`).toBe(true);
  const next = engine.applyMove(s, move, s.players[who]);
  // Nothing is ever created or lost: hands plus the bank stay the same.
  for (let r = 0; r < 5; r++) expect(next.hands.reduce((t, h) => t + h[r], 0) + next.bank[r]).toBe(s.hands.reduce((t, h) => t + h[r], 0) + s.bank[r]);
  return next;
}

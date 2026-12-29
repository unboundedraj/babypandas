/**
 * Bamboo Valley rules: a hex-island building and trading game for 2–6
 * players. Plain TypeScript, no React or browser code, so the room server can
 * run the same engine as referee.
 *
 * - Set up: each player places two huts, each with a path (in snake order);
 *   the second hut gives one of each resource around it.
 * - On your turn roll two dice. Every hex with that number pays its
 *   neighbours: 1 for a hut, 2 for a pagoda (not the hex the raccoon sits on).
 * - A 7: anyone holding more than 7 cards gives back half, then the roller
 *   moves the raccoon and takes a random card from someone next to it.
 * - Then trade (with the bank 4:1, at harbours 3:1 or 2:1, or offer a deal to
 *   a player), build, and play one fortune card.
 * - Points: hut 1, pagoda 2, lantern 1, Longest Path (5+) 2, Biggest Patrol
 *   (3+ guards) 2. Reach 10 on your turn to win.
 * - 5–6 players: a bigger valley, and after each turn the others may build in
 *   turn (no trading).
 * Randomness (dice, the card deck, steals) comes from a seed in the state, so
 * every device and the server agree; `viewFor` hides the seed, the deck and
 * other players' hands.
 */
import type { GameEngine, GameResult, Player, PlayerId, SetupOptions } from "../types";
import { graphFor, type Graph, type Size } from "./board-graph";

export const RESOURCES = ["bamboo", "clay", "tea", "rice", "stone"] as const;
export type Res = (typeof RESOURCES)[number];
/** Counts in RESOURCES order. */
export type Hand = [number, number, number, number, number];
export type Terrain = Res | "desert";
export type Card = "guard" | "lantern" | "builders" | "harvest" | "market";

export const COSTS = {
  path: [1, 1, 0, 0, 0],
  hut: [1, 1, 1, 1, 0],
  pagoda: [0, 0, 0, 2, 3],
  card: [0, 0, 1, 1, 1],
} satisfies Record<string, Hand>;
export const PIECES = { path: 15, hut: 5, pagoda: 4 };
export const WIN = 10;

export interface Hex {
  terrain: Terrain;
  /** 2–12, or 0 for the desert. */
  num: number;
}
export interface Harbor {
  edge: number;
  /** A resource for 2:1, or "any" for 3:1. */
  kind: Res | "any";
}
export interface Building {
  v: number;
  seat: number;
  pagoda: boolean;
}

export type Phase = "setup" | "roll" | "main" | "discard" | "raccoon" | "steal" | "respond" | "extra" | "over";

export type Event =
  | { kind: "roll"; by: number; dice: [number, number]; got: Hand[] }
  | { kind: "build"; by: number; what: "path" | "hut" | "pagoda" }
  | { kind: "card"; by: number }
  | { kind: "play"; by: number; card: Card; took?: number }
  | { kind: "raccoon"; by: number; hex: number }
  | { kind: "steal"; by: number; from: number }
  | { kind: "discard"; by: number; count: number }
  | { kind: "bank"; by: number; give: Res; get: Res; rate: number }
  | { kind: "trade"; by: number; with: number; accepted: boolean }
  | { kind: "end"; by: number };

export type BvMove =
  | { type: "place"; v: number }
  | { type: "path"; e: number }
  | { type: "roll" }
  | { type: "discard"; hand: Hand }
  | { type: "raccoon"; hex: number }
  | { type: "steal"; from: number }
  | { type: "build"; what: "path"; at: number }
  | { type: "build"; what: "hut" | "pagoda"; at: number }
  | { type: "buy" }
  | { type: "play"; card: "guard" | "builders" }
  | { type: "play"; card: "harvest"; take: [Res, Res] }
  | { type: "play"; card: "market"; res: Res }
  | { type: "bank"; give: Res; get: Res }
  | { type: "offer"; to: number; give: Hand; get: Hand }
  | { type: "reply"; accept: boolean }
  | { type: "end" };

export interface BvState {
  players: PlayerId[];
  size: Size;
  hexes: Hex[];
  harbors: Harbor[];
  raccoon: number;
  buildings: Building[];
  /** Path owners by edge index (-1: none). */
  paths: number[];
  hands: Hand[];
  bank: Hand;
  deck: Card[];
  /** Fortune cards held, and those bought this turn (not playable yet). */
  cards: Card[][];
  fresh: Card[][];
  guards: number[];
  phase: Phase;
  turn: number;
  /** Setup: the order of placements, and how far along it is; true while the path is due. */
  order: number[];
  step: number;
  needPath: boolean;
  /** Players who still have to give cards back after a 7, and how many. */
  owe: number[];
  /** Where to go after the raccoon: back to rolling (a guard played first) or on. */
  after: "roll" | "main";
  cardPlayed: boolean;
  freePaths: number;
  offer: { from: number; to: number; give: Hand; get: Hand } | null;
  /** 5–6 players: who builds next between turns. */
  extra: number[];
  longest: { seat: number; length: number } | null;
  army: { seat: number; size: number } | null;
  dice: [number, number] | null;
  last: Event | null;
  winner: number | null;
  seed: number;
  moves: number;
}

// ---------------------------------------------------------------- helpers

/** mulberry32: a number in [0, 1) and the next seed. */
function rand(seed: number): [number, number] {
  const next = (seed + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

function shuffle<T>(items: T[], seed: number): [T[], number] {
  const a = items.slice();
  let s = seed;
  for (let i = a.length - 1; i > 0; i--) {
    const [x, n] = rand(s);
    s = n;
    const j = Math.floor(x * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return [a, s];
}

const add = (a: Hand, b: Hand, k = 1): Hand => a.map((n, i) => n + b[i] * k) as Hand;
const covers = (have: Hand, need: Hand) => have.every((n, i) => n >= need[i]);
export const total = (h: Hand) => h.reduce((s, n) => s + n, 0);
const one = (r: Res, n = 1): Hand => RESOURCES.map((x) => (x === r ? n : 0)) as Hand;
export const resIndex = (r: Res) => RESOURCES.indexOf(r);
const isRes = (v: unknown): v is Res => typeof v === "string" && (RESOURCES as readonly string[]).includes(v);
const isHand = (v: unknown): v is Hand => Array.isArray(v) && v.length === 5 && v.every((n) => Number.isInteger(n) && n >= 0 && n <= 99);
const isIndex = (v: unknown, n: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < n;

export const graphOf = (state: BvState): Graph => graphFor(state.size);
const buildingAt = (state: BvState, v: number) => state.buildings.find((b) => b.v === v) ?? null;

// ---------------------------------------------------------------- setup

const TERRAIN: Record<Size, [Terrain, number][]> = {
  small: [["bamboo", 4], ["clay", 3], ["tea", 4], ["rice", 4], ["stone", 3], ["desert", 1]],
  large: [["bamboo", 6], ["clay", 5], ["tea", 6], ["rice", 6], ["stone", 5], ["desert", 2]],
};
const NUMBERS: Record<Size, number[]> = {
  small: [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12],
  large: [2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12],
};
const HARBORS: Record<Size, (Res | "any")[]> = {
  small: ["any", "bamboo", "any", "clay", "tea", "any", "rice", "any", "stone"],
  large: ["any", "bamboo", "any", "clay", "tea", "any", "rice", "any", "stone", "tea", "any"],
};
const DECK: Record<Size, [Card, number][]> = {
  small: [["guard", 14], ["lantern", 5], ["builders", 2], ["harvest", 2], ["market", 2]],
  large: [["guard", 20], ["lantern", 5], ["builders", 3], ["harvest", 3], ["market", 3]],
};

const expand = <T>(list: [T, number][]) => list.flatMap(([t, n]) => Array<T>(n).fill(t));

/** Lay out a valley: no 6 or 8 next to another 6 or 8. */
function deal(size: Size, seed: number): { hexes: Hex[]; seed: number } {
  const g = graphFor(size);
  let s = seed;
  for (let tries = 0; tries < 400; tries++) {
    let terrain: Terrain[];
    let nums: number[];
    [terrain, s] = shuffle(expand(TERRAIN[size]), s);
    [nums, s] = shuffle(NUMBERS[size], s);
    let k = 0;
    const hexes = terrain.map((t) => ({ terrain: t, num: t === "desert" ? 0 : nums[k++] }));
    const hot = (h: number) => hexes[h].num === 6 || hexes[h].num === 8;
    const touching = (a: number, b: number) => g.hexVerts[a].some((v) => g.hexVerts[b].includes(v));
    let ok = true;
    for (let a = 0; a < hexes.length && ok; a++) for (let b = a + 1; b < hexes.length && ok; b++) if (hot(a) && hot(b) && touching(a, b)) ok = false;
    if (ok) return { hexes, seed: s };
  }
  // Practically never reached; any layout still plays.
  const [terrain, s2] = shuffle(expand(TERRAIN[size]), s);
  let k = 0;
  return { hexes: terrain.map((t) => ({ terrain: t, num: t === "desert" ? 0 : NUMBERS[size][k++] })), seed: s2 };
}

/** Harbours spread evenly round the coast. */
function harbors(size: Size, seed: number): { harbors: Harbor[]; seed: number } {
  const g = graphFor(size);
  const [kinds, s] = shuffle(HARBORS[size], seed);
  const step = g.coast.length / kinds.length;
  return { harbors: kinds.map((kind, i) => ({ edge: g.coast[Math.floor(i * step + step / 2) % g.coast.length], kind })), seed: s };
}

// ---------------------------------------------------------------- rules

/** Whether a hut may go at v: free, with no building next door, and (after setup) on one of your paths. */
export function canHut(state: BvState, seat: number, v: number) {
  const g = graphOf(state);
  if (!isIndex(v, g.verts.length) || buildingAt(state, v)) return false;
  if (g.vertNeighbors[v].some((u) => buildingAt(state, u))) return false;
  if (state.phase === "setup") return true;
  return g.vertEdges[v].some((e) => state.paths[e] === seat);
}

/** Whether a path may go on edge e: free and joined to your hut or path (not through a rival's building). */
export function canPath(state: BvState, seat: number, e: number) {
  const g = graphOf(state);
  if (!isIndex(e, g.edges.length) || state.paths[e] !== -1) return false;
  if (state.phase === "setup") {
    // The path goes next to the hut just placed.
    const hut = state.buildings.at(-1);
    return Boolean(hut && hut.seat === seat && g.edges[e].includes(hut.v));
  }
  return g.edges[e].some((v) => {
    const b = buildingAt(state, v);
    if (b) return b.seat === seat;
    return g.vertEdges[v].some((x) => x !== e && state.paths[x] === seat);
  });
}

export const canPagoda = (state: BvState, seat: number, v: number) => {
  const b = buildingAt(state, v);
  return Boolean(b && b.seat === seat && !b.pagoda);
};

/** Pieces still in a player's box. */
export function piecesLeft(state: BvState, seat: number) {
  const mine = state.buildings.filter((b) => b.seat === seat);
  return {
    path: PIECES.path - state.paths.filter((p) => p === seat).length,
    hut: PIECES.hut - mine.filter((b) => !b.pagoda).length,
    pagoda: PIECES.pagoda - mine.filter((b) => b.pagoda).length,
  };
}

/** The best trade rate for giving `res` to the bank: 4, or 3 or 2 at a harbour. */
export function rateFor(state: BvState, seat: number, res: Res) {
  const g = graphOf(state);
  let rate = 4;
  for (const h of state.harbors) {
    if (!g.edges[h.edge].some((v) => buildingAt(state, v)?.seat === seat)) continue;
    if (h.kind === res) rate = Math.min(rate, 2);
    else if (h.kind === "any") rate = Math.min(rate, 3);
  }
  return rate;
}

/** The longest unbroken run of a player's paths (a rival's building breaks it). */
export function longestPath(state: BvState, seat: number) {
  const g = graphOf(state);
  const mine = state.paths.map((p, e) => (p === seat ? e : -1)).filter((e) => e >= 0);
  let best = 0;
  const used = new Set<number>();
  const walk = (v: number, length: number) => {
    best = Math.max(best, length);
    const b = buildingAt(state, v);
    if (length > 0 && b && b.seat !== seat) return;
    for (const e of g.vertEdges[v]) {
      if (state.paths[e] !== seat || used.has(e)) continue;
      used.add(e);
      walk(g.edges[e][0] === v ? g.edges[e][1] : g.edges[e][0], length + 1);
      used.delete(e);
    }
  };
  for (const e of mine) for (const v of g.edges[e]) walk(v, 0);
  return best;
}

/** Points everyone can see (lanterns stay hidden until the end). */
export function publicPoints(state: BvState, seat: number) {
  let p = 0;
  for (const b of state.buildings) if (b.seat === seat) p += b.pagoda ? 2 : 1;
  if (state.longest?.seat === seat) p += 2;
  if (state.army?.seat === seat) p += 2;
  return p;
}
export const points = (state: BvState, seat: number) =>
  publicPoints(state, seat) + [...state.cards[seat], ...state.fresh[seat]].filter((c) => c === "lantern").length;

/** Who sits next to the raccoon's hex and has cards to steal. */
export function victims(state: BvState, hex: number, by: number) {
  const g = graphOf(state);
  return [...new Set(g.hexVerts[hex].map((v) => buildingAt(state, v)?.seat).filter((s): s is number => s !== undefined && s !== by))].filter((s) => total(state.hands[s]) > 0);
}

/** Take one random card from `from` for `to`. */
function steal(state: BvState, to: number, from: number): BvState {
  const hand = state.hands[from];
  const n = total(hand);
  if (n === 0) return state;
  const [x, seed] = rand(state.seed);
  let pick = Math.floor(x * n);
  let r = 0;
  while (pick >= hand[r]) pick -= hand[r++];
  const hands = state.hands.slice();
  hands[from] = add(hand, one(RESOURCES[r]), -1);
  hands[to] = add(hands[to], one(RESOURCES[r]));
  return { ...state, hands, seed };
}

/** Hand out resources for a roll, keeping to what the bank has. */
function produce(state: BvState, roll: number): { hands: Hand[]; bank: Hand; got: Hand[] } {
  const g = graphOf(state);
  const want: Hand[] = state.players.map(() => [0, 0, 0, 0, 0]);
  state.hexes.forEach((h, i) => {
    if (h.num !== roll || i === state.raccoon || h.terrain === "desert") return;
    const r = resIndex(h.terrain);
    for (const v of g.hexVerts[i]) {
      const b = buildingAt(state, v);
      if (b) want[b.seat][r] += b.pagoda ? 2 : 1;
    }
  });
  const got: Hand[] = want.map((w) => w.slice() as Hand);
  for (let r = 0; r < 5; r++) {
    const asked = want.reduce((s, w) => s + w[r], 0);
    if (asked <= state.bank[r]) continue;
    // Not enough for everyone: nobody gets it, unless only one player wanted it.
    const who = want.filter((w) => w[r] > 0).length;
    for (const g2 of got) g2[r] = who === 1 ? Math.min(g2[r], state.bank[r]) : 0;
  }
  const paid = got.reduce((s, h) => add(s, h), [0, 0, 0, 0, 0] as Hand);
  return { hands: state.hands.map((h, i) => add(h, got[i])), bank: add(state.bank, paid, -1), got };
}

/** Award Longest Path and Biggest Patrol, then check for a winner. */
function settle(state: BvState): BvState {
  let longest = state.longest;
  const lengths = state.players.map((_, s) => longestPath(state, s));
  if (longest && lengths[longest.seat] < longest.length) longest = null;
  const top = Math.max(...lengths);
  if (top >= 5) {
    const leaders = lengths.map((l, s) => (l === top ? s : -1)).filter((s) => s >= 0);
    // The holder keeps it on a tie; a new sole leader takes it; a tie among others leaves it unheld.
    if (!longest || lengths[longest.seat] < top) longest = leaders.length === 1 ? { seat: leaders[0], length: top } : longest && lengths[longest.seat] === top ? longest : null;
    else longest = { seat: longest.seat, length: lengths[longest.seat] };
  } else longest = null;
  let army = state.army;
  state.guards.forEach((n, s) => {
    if (n >= 3 && (!army || n > army.size)) army = { seat: s, size: n };
  });
  const next = { ...state, longest, army };
  // You can only win on your own turn (not while building between turns).
  if (next.phase !== "setup" && next.phase !== "extra" && points(next, next.turn) >= WIN) return { ...next, phase: "over", winner: next.turn };
  return next;
}

function nextTurn(state: BvState): BvState {
  const n = state.players.length;
  const cards = state.cards.map((c, i) => [...c, ...state.fresh[i]]);
  const base = { ...state, cards, fresh: state.players.map(() => []), cardPlayed: false, freePaths: 0, dice: null, offer: null };
  if (n >= 5 && state.phase !== "extra") {
    const extra = Array.from({ length: n - 1 }, (_, i) => (state.turn + 1 + i) % n);
    return settle({ ...base, phase: "extra", extra });
  }
  return settle({ ...base, phase: "roll", extra: [], turn: (state.turn + 1) % n });
}

// ---------------------------------------------------------------- the engine

export const bvEngine: GameEngine<BvState, BvMove> = {
  setup(players: Player[], options?: SetupOptions): BvState {
    const n = players.length;
    const size: Size = n >= 5 ? "large" : "small";
    // A fixed seed may be passed in tests; games get a random one.
    const given = (options as { seed?: unknown } | undefined)?.seed;
    let seed = typeof given === "number" && Number.isInteger(given) ? given >>> 0 : Math.floor(Math.random() * 2 ** 32) >>> 0;
    const dealt = deal(size, seed);
    seed = dealt.seed;
    const ports = harbors(size, seed);
    seed = ports.seed;
    const [deck, afterDeck] = shuffle(expand(DECK[size]), seed);
    seed = afterDeck;
    const g = graphFor(size);
    const first = (options?.firstSeat ?? 0) % n;
    const round = Array.from({ length: n }, (_, i) => (first + i) % n);
    const bankEach = size === "large" ? 24 : 19;
    return {
      players: players.map((p) => p.id),
      size,
      hexes: dealt.hexes,
      harbors: ports.harbors,
      raccoon: dealt.hexes.findIndex((h) => h.terrain === "desert"),
      buildings: [],
      paths: g.edges.map(() => -1),
      hands: players.map(() => [0, 0, 0, 0, 0]),
      bank: [bankEach, bankEach, bankEach, bankEach, bankEach],
      deck,
      cards: players.map(() => []),
      fresh: players.map(() => []),
      guards: players.map(() => 0),
      phase: "setup",
      turn: first,
      order: [...round, ...round.slice().reverse()],
      step: 0,
      needPath: false,
      owe: players.map(() => 0),
      after: "main",
      cardPlayed: false,
      freePaths: 0,
      offer: null,
      extra: [],
      longest: null,
      army: null,
      dice: null,
      last: null,
      winner: null,
      seed,
      moves: 0,
    };
  },

  currentPlayer(state) {
    if (state.phase === "over") return null;
    if (state.phase === "setup") return state.players[state.order[state.step]];
    if (state.phase === "discard") return state.players[state.owe.findIndex((n) => n > 0)];
    if (state.phase === "respond") return state.players[state.offer!.to];
    if (state.phase === "extra") return state.players[state.extra[0]];
    return state.players[state.turn];
  },

  canAct(state, by) {
    const seat = state.players.indexOf(by);
    if (seat < 0 || state.phase === "over") return false;
    // After a 7 everyone who owes cards may give them back at once (online).
    if (state.phase === "discard") return state.owe[seat] > 0;
    return bvEngine.currentPlayer(state) === by;
  },

  isValidMove(state, move, by) {
    if (!move || typeof move !== "object" || !bvEngine.canAct!(state, by)) return false;
    const seat = state.players.indexOf(by);
    const m = move as unknown as Record<string, unknown>;
    const hand = state.hands[seat];
    switch (state.phase) {
      case "setup":
        return state.needPath ? m.type === "path" && canPath(state, seat, m.e as number) : m.type === "place" && canHut(state, seat, m.v as number);
      case "discard":
        return m.type === "discard" && isHand(m.hand) && total(m.hand) === state.owe[seat] && covers(hand, m.hand);
      case "raccoon":
        return m.type === "raccoon" && isIndex(m.hex, state.hexes.length) && m.hex !== state.raccoon;
      case "steal":
        return m.type === "steal" && victims(state, state.raccoon, seat).includes(m.from as number);
      case "respond":
        return m.type === "reply" && typeof m.accept === "boolean";
      case "roll":
        if (m.type === "roll") return true;
        return m.type === "play" && m.card === "guard" && !state.cardPlayed && state.cards[seat].includes("guard");
      case "extra":
      case "main": {
        const between = state.phase === "extra";
        switch (m.type) {
          case "end":
            return true;
          case "build": {
            const left = piecesLeft(state, seat);
            if (m.what === "path") return left.path > 0 && canPath(state, seat, m.at as number) && (state.freePaths > 0 || covers(hand, COSTS.path));
            if (m.what === "hut") return left.hut > 0 && canHut(state, seat, m.at as number) && covers(hand, COSTS.hut);
            if (m.what === "pagoda") return left.pagoda > 0 && canPagoda(state, seat, m.at as number) && covers(hand, COSTS.pagoda);
            return false;
          }
          case "buy":
            return state.deck.length > 0 && covers(hand, COSTS.card);
          case "play": {
            if (between || state.cardPlayed || !isCard(m.card) || m.card === "lantern" || !state.cards[seat].includes(m.card)) return false;
            if (m.card === "harvest") return Array.isArray(m.take) && m.take.length === 2 && m.take.every(isRes) && covers(state.bank, add(one(m.take[0] as Res), one(m.take[1] as Res)));
            if (m.card === "market") return isRes(m.res);
            return true;
          }
          case "bank": {
            if (between || !isRes(m.give) || !isRes(m.get) || m.give === m.get) return false;
            const rate = rateFor(state, seat, m.give);
            return hand[resIndex(m.give)] >= rate && state.bank[resIndex(m.get)] > 0;
          }
          case "offer":
            return !between && isIndex(m.to, state.players.length) && m.to !== seat && isHand(m.give) && isHand(m.get) && total(m.give) > 0 && total(m.get) > 0 && covers(hand, m.give);
          default:
            return false;
        }
      }
      default:
        return false;
    }
  },

  applyMove(state, move, by) {
    if (!bvEngine.isValidMove(state, move, by)) return state;
    const seat = state.players.indexOf(by);
    const moves = state.moves + 1;
    const pay = (s: BvState, cost: Hand): BvState => {
      const hands = s.hands.slice();
      hands[seat] = add(s.hands[seat], cost, -1);
      return { ...s, hands, bank: add(s.bank, cost) };
    };
    switch (move.type) {
      case "place": {
        let next: BvState = { ...state, buildings: [...state.buildings, { v: move.v, seat, pagoda: false }], needPath: true, moves, last: { kind: "build", by: seat, what: "hut" } };
        // The second hut pays one of each resource around it.
        if (state.step >= state.players.length) {
          const g = graphOf(state);
          const gain: Hand = [0, 0, 0, 0, 0];
          for (const h of g.vertHexes[move.v]) if (state.hexes[h].terrain !== "desert") gain[resIndex(state.hexes[h].terrain as Res)]++;
          const hands = next.hands.slice();
          hands[seat] = add(hands[seat], gain);
          next = { ...next, hands, bank: add(next.bank, gain, -1) };
        }
        return next;
      }
      case "path": {
        const paths = state.paths.slice();
        paths[move.e] = seat;
        const step = state.step + 1;
        const done = step >= state.order.length;
        return { ...state, paths, needPath: false, step, phase: done ? "roll" : "setup", turn: done ? state.order[0] : state.turn, moves, last: { kind: "build", by: seat, what: "path" } };
      }
      case "roll": {
        const [a, s1] = rand(state.seed);
        const [b, s] = rand(s1);
        const dice: [number, number] = [1 + Math.floor(a * 6), 1 + Math.floor(b * 6)];
        const sum = dice[0] + dice[1];
        if (sum === 7) {
          const owe = state.hands.map((h) => (total(h) > 7 ? Math.floor(total(h) / 2) : 0));
          const none = state.players.map(() => [0, 0, 0, 0, 0] as Hand);
          return { ...state, seed: s, dice, owe, phase: owe.some((n) => n > 0) ? "discard" : "raccoon", after: "main", moves, last: { kind: "roll", by: seat, dice, got: none } };
        }
        const p = produce(state, sum);
        return settle({ ...state, seed: s, dice, hands: p.hands, bank: p.bank, phase: "main", moves, last: { kind: "roll", by: seat, dice, got: p.got } });
      }
      case "discard": {
        const owe = state.owe.slice();
        owe[seat] = 0;
        const next = pay(state, move.hand);
        return { ...next, owe, phase: owe.some((n) => n > 0) ? "discard" : "raccoon", moves, last: { kind: "discard", by: seat, count: total(move.hand) } };
      }
      case "raccoon": {
        const next: BvState = { ...state, raccoon: move.hex, moves, last: { kind: "raccoon", by: seat, hex: move.hex } };
        const can = victims(next, move.hex, seat);
        if (can.length > 1) return { ...next, phase: "steal" };
        const robbed = can.length === 1 ? { ...steal(next, seat, can[0]), last: { kind: "steal" as const, by: seat, from: can[0] } } : next;
        return settle({ ...robbed, phase: state.after });
      }
      case "steal":
        return settle({ ...steal(state, seat, move.from), phase: state.after, moves, last: { kind: "steal", by: seat, from: move.from } });
      case "build": {
        if (move.what === "path") {
          const free = state.freePaths > 0;
          const next = free ? { ...state, freePaths: state.freePaths - 1 } : pay(state, COSTS.path);
          const paths = next.paths.slice();
          paths[move.at] = seat;
          return settle({ ...next, paths, moves, last: { kind: "build", by: seat, what: "path" } });
        }
        if (move.what === "hut") {
          const next = pay(state, COSTS.hut);
          return settle({ ...next, buildings: [...next.buildings, { v: move.at, seat, pagoda: false }], moves, last: { kind: "build", by: seat, what: "hut" } });
        }
        const next = pay(state, COSTS.pagoda);
        return settle({ ...next, buildings: next.buildings.map((b) => (b.v === move.at ? { ...b, pagoda: true } : b)), moves, last: { kind: "build", by: seat, what: "pagoda" } });
      }
      case "buy": {
        const next = pay(state, COSTS.card);
        const card = next.deck[next.deck.length - 1];
        const fresh = next.fresh.slice();
        fresh[seat] = [...fresh[seat], card];
        return settle({ ...next, deck: next.deck.slice(0, -1), fresh, moves, last: { kind: "card", by: seat } });
      }
      case "play": {
        const cards = state.cards.slice();
        const at = cards[seat].indexOf(move.card);
        cards[seat] = [...cards[seat].slice(0, at), ...cards[seat].slice(at + 1)];
        const base: BvState = { ...state, cards, cardPlayed: true, moves, last: { kind: "play", by: seat, card: move.card } };
        if (move.card === "guard") {
          const guards = state.guards.slice();
          guards[seat]++;
          return settle({ ...base, guards, phase: "raccoon", after: state.phase === "roll" ? "roll" : "main" });
        }
        if (move.card === "builders") return { ...base, freePaths: Math.min(2, piecesLeft(state, seat).path) };
        if (move.card === "harvest") {
          const take = add(one(move.take[0]), one(move.take[1]));
          const hands = base.hands.slice();
          hands[seat] = add(hands[seat], take);
          return settle({ ...base, hands, bank: add(base.bank, take, -1) });
        }
        const res = (move as { res: Res }).res;
        const r = resIndex(res);
        const took = state.hands.reduce((s, h, i) => s + (i === seat ? 0 : h[r]), 0);
        const hands = state.hands.map((h, i) => (i === seat ? add(h, one(res, took)) : add(h, one(res, h[r]), -1)));
        return settle({ ...base, hands, last: { kind: "play", by: seat, card: "market", took } });
      }
      case "bank": {
        const rate = rateFor(state, seat, move.give);
        const swap = add(one(move.get), one(move.give, rate), -1);
        const hands = state.hands.slice();
        hands[seat] = add(hands[seat], swap);
        return settle({ ...state, hands, bank: add(state.bank, swap, -1), moves, last: { kind: "bank", by: seat, give: move.give, get: move.get, rate } });
      }
      case "offer":
        return { ...state, phase: "respond", offer: { from: seat, to: move.to, give: move.give, get: move.get }, moves };
      case "reply": {
        const o = state.offer!;
        const back = { ...state, phase: "main" as const, offer: null, moves };
        if (!move.accept || !covers(state.hands[o.to], o.get) || !covers(state.hands[o.from], o.give)) return { ...back, last: { kind: "trade", by: o.from, with: o.to, accepted: false } };
        const hands = state.hands.slice();
        hands[o.from] = add(add(hands[o.from], o.give, -1), o.get);
        hands[o.to] = add(add(hands[o.to], o.get, -1), o.give);
        return settle({ ...back, hands, last: { kind: "trade", by: o.from, with: o.to, accepted: true } });
      }
      case "end": {
        if (state.phase === "extra") {
          const extra = state.extra.slice(1);
          if (extra.length) return settle({ ...state, extra, moves, last: { kind: "end", by: seat } });
          return { ...nextTurn({ ...state, extra: [] }), moves, last: { kind: "end", by: seat } };
        }
        return { ...nextTurn(state), moves, last: { kind: "end", by: seat } };
      }
    }
  },

  getResult(state): GameResult {
    return state.winner === null ? { status: "playing" } : { status: "win", winners: [state.players[state.winner]] };
  },

  /** Others' hands and cards (as counts), the deck and the seed stay hidden until the game ends. */
  viewFor(state, by) {
    if (state.phase === "over") return state;
    const seat = by === null ? -1 : state.players.indexOf(by);
    return {
      ...state,
      hands: state.hands.map((h, i) => (i === seat ? h : ([total(h), 0, 0, 0, 0].map((n, k) => (k === 0 ? n : 0)) as Hand))),
      cards: state.cards.map((c, i) => (i === seat ? c : c.map(() => "guard" as Card))),
      fresh: state.fresh.map((c, i) => (i === seat ? c : c.map(() => "guard" as Card))),
      deck: state.deck.map(() => "guard" as Card),
      seed: 0,
    };
  },
};

function isCard(v: unknown): v is Card {
  return v === "guard" || v === "lantern" || v === "builders" || v === "harvest" || v === "market";
}

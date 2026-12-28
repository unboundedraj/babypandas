/**
 * Memory Match rules: plain TypeScript, no React or browser APIs.
 *
 * Cards lie face down in a grid. On your turn turn over two: a pair is
 * yours and you go again; two different cards stay up for a moment (see
 * `revealed` and the game's `settle`), turn back, and the next player goes.
 * When every pair is found, the most pairs wins (leaders share the win; an
 * all-way tie is a draw). One player plays solo, counting turns.
 *
 * Hidden information: `viewFor` hides the faces of cards that are face down,
 * so an online player never receives a face they haven't been shown.
 */
import type { GameEngine, GameResult, Player, PlayerId } from "../types";

export const SIZES = { small: 8, classic: 12, large: 18 } as const;
export type SizeId = keyof typeof SIZES;
/** Columns for each size (the rows follow). */
export const COLUMNS: Record<SizeId, number> = { small: 4, classic: 6, large: 6 };
/** How many different pictures there are. */
export const FACE_COUNT = 18;
/** A face the viewer isn't allowed to see. */
export const HIDDEN = -1;

export interface Card {
  /** Which picture (0..FACE_COUNT-1), or HIDDEN in a view. */
  face: number;
  /** The seat that found this card's pair, or null while it's in play. */
  by: number | null;
  /** Shown at least once (everyone saw it then). */
  seen: boolean;
}

export interface MemoryState {
  players: PlayerId[];
  size: SizeId;
  cards: Card[];
  /** Seat whose turn it is. */
  turn: number;
  /** The cards turned over so far this turn (0 or 1 of them; a second ends the pick). */
  flipped: number[];
  /** Two different cards just shown; they turn back when the next card is picked. */
  revealed: { cards: [number, number]; key: number } | null;
  pairs: number[];
  /** Turns taken by each seat (a turn is two cards). */
  turns: number[];
  /** Whether the last pick was a pair (the same player goes again). */
  lastPair: boolean;
  /** For the next shuffle; hidden in views. */
  seed: number;
}

export type MemoryMove = { card: number };

/** mulberry32. */
function rand(seed: number): [number, number] {
  const next = (seed + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

/** A shuffled deck of `pairs` pairs, using pictures chosen at random too. */
export function deal(pairs: number, seed: number): { faces: number[]; seed: number } {
  let s = seed;
  const pick = Array.from({ length: FACE_COUNT }, (_, i) => i);
  for (let i = pick.length - 1; i > 0; i--) {
    const [r, n] = rand(s);
    s = n;
    const j = Math.floor(r * (i + 1));
    [pick[i], pick[j]] = [pick[j], pick[i]];
  }
  const faces = pick.slice(0, pairs).flatMap((f) => [f, f]);
  for (let i = faces.length - 1; i > 0; i--) {
    const [r, n] = rand(s);
    s = n;
    const j = Math.floor(r * (i + 1));
    [faces[i], faces[j]] = [faces[j], faces[i]];
  }
  return { faces, seed: s };
}

const isSize = (v: unknown): v is SizeId => v === "small" || v === "classic" || v === "large";

/** Whether a card shows its face right now. */
export function isUp(s: MemoryState, i: number): boolean {
  return s.cards[i].by !== null || s.flipped.includes(i) || (s.revealed?.cards.includes(i) ?? false);
}

export const finished = (s: MemoryState) => s.cards.every((c) => c.by !== null);

export const memoryEngine: GameEngine<MemoryState, MemoryMove> = {
  setup(players: Player[], options?: unknown): MemoryState {
    const o = (options ?? {}) as { firstSeat?: number; variant?: string; seed?: number };
    const size: SizeId = isSize(o.variant) ? o.variant : "classic";
    const seed = (o.seed ?? Math.floor(Math.random() * 2 ** 32)) >>> 0;
    const { faces, seed: next } = deal(SIZES[size], seed);
    const n = players.length;
    return {
      players: players.map((p) => p.id),
      size,
      cards: faces.map((face) => ({ face, by: null, seen: false })),
      turn: (((o.firstSeat ?? 0) % n) + n) % n,
      flipped: [],
      revealed: null,
      pairs: players.map(() => 0),
      turns: players.map(() => 0),
      lastPair: false,
      seed: next,
    };
  },

  currentPlayer(s) {
    return finished(s) ? null : s.players[s.turn];
  },

  isValidMove(s, move, by) {
    if (finished(s) || s.players[s.turn] !== by) return false;
    const i = move?.card;
    if (!Number.isInteger(i) || i < 0 || i >= s.cards.length) return false;
    return s.cards[i].by === null && !s.flipped.includes(i);
  },

  applyMove(s, move) {
    const i = move.card;
    const cards = s.cards.map((c, k) => (k === i ? { ...c, seen: true } : c));
    // The cards from the last miss turn back now.
    let revealed = s.revealed;
    if (revealed) revealed = null;
    const flipped = [...s.flipped, i];
    if (flipped.length < 2) return { ...s, cards, flipped, revealed, lastPair: false };

    const [a, b] = flipped;
    const turns = s.turns.map((t, k) => (k === s.turn ? t + 1 : t));
    if (cards[a].face === cards[b].face) {
      const pairs = s.pairs.map((p, k) => (k === s.turn ? p + 1 : p));
      cards[a] = { ...cards[a], by: s.turn };
      cards[b] = { ...cards[b], by: s.turn };
      return { ...s, cards, flipped: [], revealed, pairs, turns, lastPair: true };
    }
    const key = (s.revealed?.key ?? 0) + turns.reduce((x, y) => x + y, 0);
    return {
      ...s,
      cards,
      flipped: [],
      revealed: { cards: [a, b], key },
      turns,
      turn: (s.turn + 1) % s.players.length,
      lastPair: false,
    };
  },

  getResult(s): GameResult {
    if (!finished(s)) return { status: "playing" };
    const best = Math.max(...s.pairs);
    const winners = s.players.filter((_, k) => s.pairs[k] === best);
    if (winners.length === s.players.length && s.players.length > 1) return { status: "draw" };
    return { status: "win", winners };
  },

  getValidMoves(s, by) {
    if (finished(s) || s.players[s.turn] !== by) return [];
    return s.cards.flatMap((c, i) => (c.by === null && !s.flipped.includes(i) ? [{ card: i }] : []));
  },

  viewFor(s) {
    return {
      ...s,
      seed: 0,
      cards: s.cards.map((c, i) => (isUp(s, i) ? c : { ...c, face: HIDDEN })),
    };
  },
};

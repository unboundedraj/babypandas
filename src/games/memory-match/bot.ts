/**
 * Panda Bot for Memory Match. It only "remembers" cards that have been shown
 * (`seen`), and forgets some of them depending on the level: Easy recalls
 * about a third, Medium about two thirds, Hard nearly all.
 */
import type { BotLevel, PlayerId } from "../types";
import type { MemoryMove, MemoryState } from "./engine";

const RECALL: Record<BotLevel, number> = { easy: 0.3, medium: 0.65, hard: 0.96 };

export function memoryBot(s: MemoryState, _me: PlayerId, level: BotLevel, random: () => number = Math.random): MemoryMove {
  const open = s.cards.flatMap((c, i) => (c.by === null && !s.flipped.includes(i) ? [i] : []));
  // What the bot remembers: face by card, for seen cards it recalls this turn.
  const memory = new Map<number, number>();
  for (const i of open) if (s.cards[i].seen && random() < RECALL[level]) memory.set(i, s.cards[i].face);
  const unseen = open.filter((i) => !s.cards[i].seen);
  const any = (list: number[]) => list[Math.floor(random() * list.length)];

  if (s.flipped.length === 1) {
    const face = s.cards[s.flipped[0]].face;
    for (const [i, f] of memory) if (f === face) return { card: i };
    // No match remembered: try a card never seen, else one not known to differ.
    if (unseen.length) return { card: any(unseen) };
    const notKnown = open.filter((i) => !memory.has(i));
    return { card: any(notKnown.length ? notKnown : open) };
  }

  // First card: go for a remembered pair if there is one.
  const byFace = new Map<number, number[]>();
  for (const [i, f] of memory) byFace.set(f, [...(byFace.get(f) ?? []), i]);
  for (const cards of byFace.values()) if (cards.length >= 2) return { card: cards[0] };
  if (unseen.length) return { card: any(unseen) };
  return { card: any(open) };
}

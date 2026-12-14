/**
 * Computer player.
 * Easy: random, taking a box only some of the time.
 * Medium: always takes boxes; otherwise draws a "safe" line that gives no box away.
 * Hard: like Medium, and when every line gives something away, gives the fewest boxes.
 */
import type { BotLevel, PlayerId } from "../types";
import { boxesOf, dotsAndBoxesEngine as engine, sidesDrawn, type DotsAndBoxesMove, type DotsAndBoxesState } from "./engine";

type Random = () => number;
const pick = <T,>(items: T[], random: Random): T => items[Math.min(items.length - 1, Math.floor(random() * items.length))];

/** Lines that close at least one box right now. */
export function capturingLines(state: DotsAndBoxesState): number[] {
  return state.lines.flatMap((l, i) => (l === null && boxesOf(state, i).some((b) => state.boxes[b] === null && sidesDrawn(state, b) === 3) ? [i] : []));
}

/** Lines that close nothing and leave no box with three sides for the next player. */
export function safeLines(state: DotsAndBoxesState): number[] {
  return state.lines.flatMap((l, i) => (l === null && boxesOf(state, i).every((b) => sidesDrawn(state, b) < 2) ? [i] : []));
}

/** Boxes the next player could take in a row after `line` is drawn (greedy capture). */
export function boxesGivenAway(state: DotsAndBoxesState, line: number): number {
  let s = engine.applyMove(state, line, state.players[state.turn]);
  const taker = s.players[s.turn];
  let taken = 0;
  for (;;) {
    const caps = capturingLines(s);
    if (caps.length === 0 || s.players[s.turn] !== taker || engine.getResult(s).status !== "playing") break;
    const before = s.boxes.filter((b) => b !== null).length;
    s = engine.applyMove(s, caps[0], taker);
    taken += s.boxes.filter((b) => b !== null).length - before;
  }
  return taken;
}

export function dotsAndBoxesBot(state: DotsAndBoxesState, me: PlayerId, level: BotLevel, random: Random = Math.random): DotsAndBoxesMove {
  const moves = engine.getValidMoves!(state, me);
  if (moves.length === 0) throw new Error("Bot has no move");
  const caps = capturingLines(state);

  if (level === "easy") {
    if (caps.length && random() < 0.5) return pick(caps, random);
    return pick(moves, random);
  }

  if (caps.length) return pick(caps, random);
  const safe = safeLines(state);
  if (safe.length) return pick(safe, random);
  if (level === "medium") return pick(moves, random);

  // Hard: every line gives boxes away, so give the fewest.
  let fewest = Infinity;
  let options: number[] = [];
  for (const m of moves) {
    const given = boxesGivenAway(state, m);
    if (given < fewest) {
      fewest = given;
      options = [m];
    } else if (given === fewest) options.push(m);
  }
  return pick(options, random);
}

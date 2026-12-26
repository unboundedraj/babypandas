/**
 * Panda Bot for Ludo. It weighs each token it could move: knocking a rival
 * out, getting home, leaving base, reaching a safe square, and not stopping
 * just in front of a rival. Easy picks at random; Medium sometimes slips.
 */
import type { BotLevel, PlayerId } from "../types";
import { HOME, SAFE, movable, squareOf, target, type LudoMove, type LudoState } from "./engine";

/** Could a rival land on this square with one roll? */
function danger(state: LudoState, seat: number, square: number) {
  if (square < 0 || SAFE.includes(square)) return false;
  return state.tokens.some((list, s) => s !== seat && list.some((p) => {
    const at = squareOf(state, s, p);
    if (at < 0) return false;
    const gap = (square - at + 52) % 52;
    return gap >= 1 && gap <= 6;
  }));
}

export function ludoBot(state: LudoState, me: PlayerId, level: BotLevel): LudoMove {
  if (state.phase === "roll") return { type: "roll" };
  const seat = state.turn;
  const die = state.die!;
  const options = movable(state, seat, die);
  if (level === "easy" || options.length === 1) return { type: "move", token: options[Math.floor(Math.random() * options.length)] };
  const scored = options.map((token) => {
    const from = state.tokens[seat][token];
    const to = target(from, die)!;
    const sq = squareOf(state, seat, to);
    let v = to * 0.6;
    if (from < 0) v += 45;
    if (to === HOME) v += 70;
    if (to > 50 && from <= 50) v += 30;
    if (sq >= 0 && !SAFE.includes(sq)) v += state.tokens.some((list, s) => s !== seat && list.some((p) => squareOf(state, s, p) === sq)) ? 100 : 0;
    if (SAFE.includes(sq)) v += 18;
    if (danger(state, seat, sq)) v -= 40;
    if (from >= 0 && danger(state, seat, squareOf(state, seat, from))) v += 25;
    return { token, v: v + (level === "medium" ? Math.random() * 30 : 0) };
  });
  scored.sort((a, b) => b.v - a.v);
  return { type: "move", token: scored[0].token };
}

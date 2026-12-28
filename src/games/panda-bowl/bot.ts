/**
 * Panda Bot for Panda Bowl: it tries a spread of release points, angles and
 * curves in the real physics and keeps the one that knocks down the most,
 * then wobbles like a person. Levels change how many it tries and the wobble.
 */
import type { BotLevel, PlayerId } from "../types";
import type { BowlState } from "./engine";
import { roll, type Roll } from "./physics";

const LEVELS = {
  easy: { tries: 10, aim: 0.03, spot: 8, power: 0.15, hook: 0.4 },
  medium: { tries: 30, aim: 0.012, spot: 4, power: 0.08, hook: 0.2 },
  hard: { tries: 70, aim: 0.005, spot: 1.5, power: 0.03, hook: 0.08 },
} as const;

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function bowlBot(state: BowlState, _me: PlayerId, level: BotLevel): Roll {
  const L = LEVELS[level];
  let best: { r: Roll; k: number } | null = null;
  for (let i = 0; i < L.tries; i++) {
    const r: Roll = { x: Math.round(rand(-30, 30)), dx: rand(-0.04, 0.04), dy: 1, power: rand(0.65, 1), hook: rand(-0.8, 0.8) };
    const k = roll(state.pins, r).knocked.length;
    if (!best || k > best.k) best = { r, k };
  }
  const r = best!.r;
  return {
    x: clamp(r.x + rand(-L.spot, L.spot), -40, 40),
    dx: clamp(r.dx + rand(-L.aim, L.aim), -1, 1),
    dy: 1,
    power: clamp(r.power + rand(-L.power, L.power), 0, 1),
    hook: clamp(r.hook + rand(-L.hook, L.hook), -1, 1),
  };
}

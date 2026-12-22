/**
 * Panda Bot for Who's That Panda? (the Question List game only). It keeps the
 * pandas the answers allow and asks the question that splits them best.
 * Easy asks at random, Medium splits well, Hard also guesses early when a
 * coin flip beats waiting.
 */
import type { BotLevel, PlayerId } from "../types";
import { type Seat, type WhoMove, type WhoState, standing } from "./engine";
import { FACES, QUESTIONS } from "./faces";

export function whoBot(state: WhoState, me: PlayerId, level: BotLevel): WhoMove {
  const seat = state.players.indexOf(me) as Seat;
  if (state.phase === "pick") return { type: "pick", face: state.order[Math.floor(Math.random() * state.order.length)] };
  if (state.pending) return { type: "answer", yes: Math.random() < 0.5 };

  const left = standing(state, seat);
  const rivalLeft = standing(state, seat === 0 ? 1 : 0).length;
  const pick = () => left[Math.floor(Math.random() * left.length)];
  if (left.length === 1) return { type: "guess", face: left[0] };
  // When the rival is about to name ours, a coin flip beats one more question.
  if (level === "hard" && left.length === 2 && rivalLeft <= 2) return { type: "guess", face: pick() };

  const asked = new Set(state.log.filter((a) => a.by === seat).map((a) => a.q));
  const open = QUESTIONS.filter((q) => !asked.has(q.id));
  const useful = open.filter((q) => {
    const yes = left.filter((f) => q.test(FACES[f])).length;
    return yes > 0 && yes < left.length;
  });
  if (!useful.length) return { type: "guess", face: pick() };
  // Easy asks whatever comes to mind, even questions that can't help.
  if (level === "easy" && Math.random() < 0.75) {
    const any = open.length ? open : useful;
    return { type: "ask", q: any[Math.floor(Math.random() * any.length)].id };
  }
  // The question whose answer splits the pandas left most evenly.
  const scored = useful.map((q) => ({ q, gap: Math.abs(left.filter((f) => q.test(FACES[f])).length * 2 - left.length) }));
  const best = Math.min(...scored.map((s) => s.gap));
  const top = scored.filter((s) => s.gap === best);
  return { type: "ask", q: top[Math.floor(Math.random() * top.length)].q.id };
}

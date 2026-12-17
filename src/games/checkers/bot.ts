/**
 * Checkers bot. Easy plays a random legal move; Medium searches 3 plies and
 * sometimes picks a slightly weaker move; Hard uses alpha-beta with iterative
 * deepening (up to 10 plies, within a budget of 50,000 positions) and an evaluation that
 * values kings, advancing men, the centre and a guarded back row.
 */
import type { BotLevel, PlayerId } from "../types";
import {
  SIZE,
  colOf,
  legalMoves,
  playGrid,
  rowOf,
  toGrid,
  type CheckersMove,
  type CheckersState,
  type GenMove,
  type Grid,
  type Seat,
} from "./engine";

const WIN = 100_000;

function evaluate(g: Grid, seat: Seat): number {
  let score = 0;
  for (let i = 0; i < SIZE * SIZE; i++) {
    const v = g[i];
    if (v === 0) continue;
    const mine = seat === 0 ? v > 0 : v < 0;
    const king = Math.abs(v) === 2;
    const r = rowOf(i);
    const c = colOf(i);
    const pieceSeat: Seat = v > 0 ? 0 : 1;
    let value = king ? 175 : 100;
    if (!king) {
      // Closer to crowning is better; the back row guards against kings.
      const advance = pieceSeat === 0 ? SIZE - 1 - r : r;
      value += advance * 4;
      if (advance === 0) value += 8;
    }
    if (c >= 2 && c <= 5 && r >= 2 && r <= 5) value += 6;
    if (c === 0 || c === SIZE - 1) value -= 3;
    score += mine ? value : -value;
  }
  return score;
}

interface Search {
  nodes: number;
  budget: number;
}

function negamax(
  g: Grid,
  seat: Seat,
  depth: number,
  alpha: number,
  beta: number,
  s: Search,
  ply: number,
): number {
  const moves = legalMoves(g, seat);
  if (moves.length === 0) return -WIN + ply;
  // Keep searching through captures so the bot doesn't stop mid-exchange.
  if (depth <= 0 && !moves[0].captured.length) return evaluate(g, seat);
  if (depth <= -4 || s.nodes > s.budget) return evaluate(g, seat);
  s.nodes++;
  let best = -Infinity;
  for (const m of order(moves)) {
    const v = -negamax(
      playGrid(g, m, seat),
      seat === 0 ? 1 : 0,
      depth - 1,
      -beta,
      -alpha,
      s,
      ply + 1,
    );
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

/** Bigger captures and crowning moves first (better pruning). */
function order(moves: GenMove[]): GenMove[] {
  return [...moves].sort((a, b) => b.captured.length - a.captured.length);
}

function scoreMoves(
  g: Grid,
  seat: Seat,
  moves: GenMove[],
  depth: number,
  s: Search,
) {
  return moves.map((m) => ({
    m,
    v: -negamax(
      playGrid(g, m, seat),
      seat === 0 ? 1 : 0,
      depth - 1,
      -Infinity,
      Infinity,
      s,
      1,
    ),
  }));
}

export function checkersBot(
  state: CheckersState,
  me: PlayerId,
  level: BotLevel,
  random: () => number = Math.random,
): CheckersMove {
  const seat: Seat = state.players[0] === me ? 0 : 1;
  const g = toGrid(state.board);
  const moves = legalMoves(g, seat);
  if (moves.length === 0) throw new Error("No legal moves");
  if (moves.length === 1) return { path: moves[0].path };
  const pick = (m: GenMove) => ({ path: m.path });

  if (level === "easy") return pick(moves[Math.floor(random() * moves.length)]);

  if (level === "medium") {
    const scored = scoreMoves(g, seat, moves, 3, {
      nodes: 0,
      budget: 20_000,
    }).sort((a, b) => b.v - a.v);
    // Usually the best move; sometimes one that's nearly as good.
    const close = scored.filter((x) => x.v >= scored[0].v - 40);
    return pick(
      (random() < 0.7 ? scored[0] : close[Math.floor(random() * close.length)])
        .m,
    );
  }

  // Hard: deepen until the budget runs out; keep the best fully searched answer.
  let best = moves[0];
  const s: Search = { nodes: 0, budget: 50_000 };
  for (let depth = 2; depth <= 10; depth++) {
    const before = s.nodes;
    const scored = scoreMoves(g, seat, moves, depth, s);
    if (s.nodes > s.budget && depth > 2) break;
    scored.sort((a, b) => b.v - a.v);
    const top = scored.filter((x) => x.v === scored[0].v);
    best = top[Math.floor(random() * top.length)].m;
    if (scored[0].v > WIN / 2 || s.nodes === before) break;
  }
  return pick(best);
}

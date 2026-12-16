/**
 * Panda Bot for 8-Ball Pool. It lines up "ghost ball" shots at its own balls
 * into every pocket, tries the best ones in the real engine, and keeps the
 * shot with the best outcome. Levels change how many shots it tries, whether
 * it thinks about the next shot (Hard also tries more powers), and how far
 * its aim and power wobble.
 */
import type { BotLevel, PlayerId } from "../types";
import { onEight, poolEngine, targets, defaultCueSpot, type PoolMove, type PoolState, type Seat } from "./engine";
import { BALL_R, FOOT_X, HEAD_X, MAX_SPEED, MID_Y, POCKETS, TABLE_H, TABLE_W, canPlaceCue } from "./physics";

interface Plan {
  dx: number;
  dy: number;
  pocket: number;
  quality: number;
  length: number;
}

const LEVELS = {
  easy: { lines: 4, wobble: 2.4, powerWobble: 0.1, lookAhead: false, pickFrom: 3, placements: 0 },
  medium: { lines: 8, wobble: 0.9, powerWobble: 0.05, lookAhead: false, pickFrom: 1, placements: 6 },
  hard: { lines: 12, wobble: 0.22, powerWobble: 0.02, lookAhead: true, pickFrom: 1, placements: 10 },
} as const;

/** The point to send a ball at: a little inside the pocket's mouth. */
function mouth(p: number) {
  const k = POCKETS[p];
  const cx = TABLE_W / 2;
  const cy = TABLE_H / 2;
  const ex = cx - k.x;
  const ey = cy - k.y;
  const l = Math.sqrt(ex * ex + ey * ey);
  return { x: k.x + (ex / l) * 2.2, y: k.y + (ey / l) * 2.2 };
}

/** Straight-line shots from (cx, cy) at `seat`'s balls into each pocket, best first. */
function plans(state: PoolState, seat: Seat, cx: number, cy: number): Plan[] {
  const out: Plan[] = [];
  for (const n of targets(state, seat)) {
    const b = state.balls.find((x) => x.n === n && x.pocket === null);
    if (!b) continue;
    for (let p = 0; p < POCKETS.length; p++) {
      const m = mouth(p);
      let ux = m.x - b.x;
      let uy = m.y - b.y;
      const run = Math.sqrt(ux * ux + uy * uy);
      ux /= run;
      uy /= run;
      const gx = b.x - ux * 2 * BALL_R;
      const gy = b.y - uy * 2 * BALL_R;
      const dx = gx - cx;
      const dy = gy - cy;
      const reach = Math.sqrt(dx * dx + dy * dy);
      if (reach < 1e-6) continue;
      const cos = (dx * ux + dy * uy) / reach;
      if (cos < 0.3) continue;
      out.push({ dx, dy, pocket: p, quality: (cos * cos) / (1 + (reach + run) / 150), length: reach + run });
    }
  }
  return out.sort((a, b) => b.quality - a.quality);
}

function rand(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function score(state: PoolState, next: PoolState, seat: Seat, lookAhead: boolean) {
  if (next.winner === seat) return 1e6;
  if (next.winner !== null) return -1e6;
  const last = next.last!;
  if (last.foul) return -500;
  if (!last.again) return lookAhead ? -20 * Math.min(3, openShots(next, (1 - seat) as Seat)) : 0;
  return 1000 + 50 * last.potted.length + (lookAhead ? 60 * Math.min(3, openShots(next, seat)) : 0);
}

/** Roughly how many good shots `seat` has from where the cue ball sits. */
function openShots(state: PoolState, seat: Seat) {
  const cue = state.balls.find((b) => b.n === 0)!;
  if (cue.pocket !== null) return 3;
  return plans(state, seat, cue.x, cue.y).filter((p) => p.quality > 0.45).length;
}

/** A power that sends the ball about `length` units with some to spare (see shotSpeed). */
function power(length: number) {
  const speed = 14 + 386 * Math.min(0.9, Math.max(0.22, 0.2 + length / 300));
  return Math.min(1, Math.pow((speed - 14) / (MAX_SPEED - 14), 2 / 3));
}

export function poolBot(state: PoolState, me: PlayerId, level: BotLevel): PoolMove {
  const L = LEVELS[level];
  const seat = state.turn;
  if (state.players[seat] !== me) return { dx: 1, dy: 0, power: 0.5 };

  // The break: from the kitchen, hard at the head ball.
  if (!state.broken) {
    const cue = { x: HEAD_X - 15, y: MID_Y + rand(-6, 6) };
    const head = state.balls.find((b) => b.n !== 0 && b.pocket === null && b.x <= FOOT_X + 0.1) ?? { x: FOOT_X, y: MID_Y };
    return wobble({ cue, dx: head.x - cue.x, dy: head.y - cue.y + rand(-0.4, 0.4), power: rand(0.9, 1) }, L);
  }

  const eight = onEight(state, seat);
  // Where the cue ball can start from.
  const starts: { x: number; y: number }[] = [];
  if (state.inHand) {
    const kitchen = state.inHand === "kitchen";
    starts.push(defaultCueSpot(state));
    const behind = [] as { x: number; y: number; q: number }[];
    for (const n of targets(state, seat)) {
      const b = state.balls.find((x) => x.n === n && x.pocket === null);
      if (!b) continue;
      for (let p = 0; p < POCKETS.length; p++) {
        const m = mouth(p);
        let ux = m.x - b.x;
        let uy = m.y - b.y;
        const run = Math.sqrt(ux * ux + uy * uy);
        ux /= run;
        uy /= run;
        for (const back of [14, 26]) {
          const x = b.x - ux * (2 * BALL_R + back);
          const y = b.y - uy * (2 * BALL_R + back);
          if (canPlaceCue(state.balls, x, y, kitchen)) behind.push({ x, y, q: 1 / (1 + run / 100) });
        }
      }
    }
    behind.sort((a, b) => b.q - a.q);
    starts.push(...behind.slice(0, L.placements || 1));
  } else {
    const cue = state.balls.find((b) => b.n === 0)!;
    starts.push({ x: cue.x, y: cue.y });
  }

  const tried: { move: PoolMove; value: number }[] = [];
  const me0 = state.players[seat];
  for (const start of starts) {
    const lines = plans(state, seat, start.x, start.y).slice(0, state.inHand ? 3 : L.lines);
    for (const plan of lines) {
      const base = power(plan.length);
      const powers = L.lookAhead ? [Math.max(0.15, base - 0.1), base, Math.min(1, base + 0.15)] : [base, Math.min(1, base + 0.15)];
      for (const pw of powers) {
        const move: PoolMove = { dx: plan.dx, dy: plan.dy, power: pw };
        if (state.inHand) move.cue = { x: start.x, y: start.y };
        if (eight) move.pocket = plan.pocket;
        if (!poolEngine.isValidMove(state, move, me0)) continue;
        tried.push({ move, value: score(state, poolEngine.applyMove(state, move, me0), seat, L.lookAhead) });
      }
    }
  }
  tried.sort((a, b) => b.value - a.value);

  if (!tried.length || tried[0].value < 0) {
    // No good pot: just hit one of ours softly so it isn't a foul.
    const start = starts[0];
    for (const n of targets(state, seat)) {
      const b = state.balls.find((x) => x.n === n && x.pocket === null);
      if (!b) continue;
      const move: PoolMove = { dx: b.x - start.x, dy: b.y - start.y, power: 0.4 };
      if (state.inHand) move.cue = { ...start };
      if (eight) move.pocket = 0;
      if (!poolEngine.isValidMove(state, move, me0)) continue;
      tried.push({ move, value: score(state, poolEngine.applyMove(state, move, me0), seat, false) });
    }
    tried.sort((a, b) => b.value - a.value);
  }
  const pick = tried[Math.floor(Math.random() * Math.min(L.pickFrom, tried.length))]?.move;
  if (!pick) {
    const move: PoolMove = { dx: 1, dy: 0.01, power: 0.5 };
    if (state.inHand) move.cue = defaultCueSpot(state);
    if (eight) move.pocket = 0;
    return move;
  }
  return wobble(pick, L);
}

/** A human-sized miss: turn the aim a little and change the power a little. */
function wobble(move: PoolMove, L: (typeof LEVELS)[BotLevel]): PoolMove {
  const deg = (Math.random() + Math.random() + Math.random() - 1.5) * L.wobble;
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const power = Math.min(1, Math.max(0.05, move.power + rand(-L.powerWobble, L.powerWobble)));
  return { ...move, dx: move.dx * c - move.dy * s, dy: move.dx * s + move.dy * c, power };
}

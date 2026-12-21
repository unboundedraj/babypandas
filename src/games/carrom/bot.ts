/**
 * Panda Bot for carrom. It looks along the baseline for straight shots at its
 * own men (and the queen when she can be taken), tries the best ones in the
 * real physics, and keeps the best outcome. Levels change how many shots it
 * tries and how far its aim and power wobble.
 */
import type { BotLevel, PlayerId } from "../types";
import { carromEngine, colourOf, colourOfMan, freePos, menLeft, sideOf, teamOf, type CarromMove, type CarromState } from "./engine";
import { BASE_MAX, BASE_MIN, BOARD, DECEL, FORWARD, MAN_R, MAX_SPEED, POCKETS, STRIKER_R, isFree, strikerAt } from "./physics";

const LEVELS = {
  easy: { tries: 6, wobble: 3.2, power: 0.1, pickFrom: 3 },
  medium: { tries: 16, wobble: 1.3, power: 0.06, pickFrom: 1 },
  hard: { tries: 44, wobble: 0.35, power: 0.02, pickFrom: 1 },
} as const;

interface Plan {
  move: CarromMove;
  quality: number;
}

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/** The power that gives this speed (the inverse of `flickSpeed`). */
const powerFor = (speed: number) => Math.min(1, Math.max(0.12, Math.pow(Math.max(0, speed - 30) / (MAX_SPEED - 30), 2 / 3)));

/** Whether a disc of radius `rad` can travel from a to b without touching a man (other than `skip`). */
function clear(state: CarromState, ax: number, ay: number, bx: number, by: number, rad: number, skip: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  return state.discs.every((d) => {
    if (d.in || d.n === skip) return true;
    const t = Math.min(1, Math.max(0, ((d.x - ax) * dx + (d.y - ay) * dy) / len2));
    const ex = d.x - (ax + dx * t);
    const ey = d.y - (ay + dy * t);
    return ex * ex + ey * ey >= (rad + MAN_R) * (rad + MAN_R);
  });
}

/** Men this seat wants to pocket now. */
function wanted(state: CarromState) {
  const mine = colourOf(state, teamOf(state.turn));
  const left = menLeft(state.discs, mine);
  return state.discs.filter((d) => {
    if (d.in) return false;
    if (d.n === 1) return state.queen === "board" && left < 9;
    // Leave the last man until the queen is dealt with.
    return colourOfMan(d.n) === mine && !(left === 1 && state.queen === "board");
  });
}

function plans(state: CarromState): Plan[] {
  const side = sideOf(state, state.turn);
  const [fx, fy] = FORWARD[side];
  const out: Plan[] = [];
  for (const man of wanted(state)) {
    for (const pocket of POCKETS) {
      const px = pocket.x - man.x;
      const py = pocket.y - man.y;
      const run = Math.sqrt(px * px + py * py) || 1;
      const ux = px / run;
      const uy = py / run;
      if (!clear(state, man.x, man.y, pocket.x, pocket.y, MAN_R * 0.95, man.n)) continue;
      // Where the striker must be when it meets the man.
      const gx = man.x - ux * (STRIKER_R + MAN_R);
      const gy = man.y - uy * (STRIKER_R + MAN_R);
      if (gx < STRIKER_R || gy < STRIKER_R || gx > BOARD - STRIKER_R || gy > BOARD - STRIKER_R) continue;
      for (let pos = BASE_MIN; pos <= BASE_MAX; pos += 4) {
        const s = strikerAt(side, pos);
        if (!isFree(state.discs, s.x, s.y, STRIKER_R)) continue;
        const dx = gx - s.x;
        const dy = gy - s.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 1 || dx * fx + dy * fy <= 0.05 * dist) continue;
        const cut = (dx * ux + dy * uy) / dist;
        if (cut < 0.25 || !clear(state, s.x, s.y, gx, gy, STRIKER_R * 0.98, man.n)) continue;
        // Enough speed for the man to reach the pocket, after the striker has slowed on the way.
        const manSpeed = Math.sqrt(2 * DECEL * (run + 14));
        const atHit = manSpeed / (1.35 * cut);
        const speed = Math.sqrt(atHit * atHit + 2 * DECEL * dist);
        out.push({ move: { pos, dx, dy, power: powerFor(speed) }, quality: (cut * cut) / (1 + (run + dist * 0.5) / 80) + (man.n === 1 ? 0.15 : 0) });
      }
    }
  }
  return out.sort((a, b) => b.quality - a.quality);
}

function value(state: CarromState, next: CarromState) {
  const team = teamOf(state.turn);
  const last = next.last!;
  if (last.board) return last.board.team === team ? 5000 : -5000;
  const mine = colourOf(state, team);
  const own = last.pocketed.filter((n) => colourOfMan(n) === mine).length;
  const theirs = last.pocketed.length - own - (last.pocketed.includes(1) ? 1 : 0);
  let v = own * 100 - theirs * 70 - last.returned.length * 40;
  if (last.foul) v -= 200;
  if (last.queen === "covered") v += 250;
  if (last.queen === "pocketed") v += 90;
  if (last.again) v += 60;
  return v;
}

/** Straight at one of its men (or the pack, for the break) when there is no clean shot. */
function push(state: CarromState): CarromMove[] {
  const side = sideOf(state, state.turn);
  const [fx, fy] = FORWARD[side];
  const out: CarromMove[] = [];
  const breaking = !state.discs.some((d) => d.in) && state.discs.every((d) => (d.x - 50) * (d.x - 50) + (d.y - 50) * (d.y - 50) < 110);
  for (const pos of breaking ? [44, 50, 56] : [26, 38, 50, 62, 74]) {
    const p = freePos(state, side, pos);
    const s = strikerAt(side, p);
    const men = breaking ? [{ x: 50, y: 50 }] : wanted(state).slice(0, 5);
    for (const man of men) {
      const dx = man.x - s.x;
      const dy = man.y - s.y;
      if (dx * fx + dy * fy > 0.5) out.push({ pos: p, dx, dy, power: breaking ? rand(0.75, 1) : 0.5 });
    }
    if (!breaking) out.push({ pos: p, dx: fx + rand(-0.6, 0.6) * Math.abs(fy), dy: fy + rand(-0.6, 0.6) * Math.abs(fx), power: 0.7 });
  }
  return out;
}

export function carromBot(state: CarromState, me: PlayerId, level: BotLevel): CarromMove {
  const L = LEVELS[level];
  const tried: { move: CarromMove; v: number }[] = [];
  const run = (move: CarromMove) => {
    if (carromEngine.isValidMove(state, move, me)) tried.push({ move, v: value(state, carromEngine.applyMove(state, move, me)) });
  };
  for (const p of plans(state).slice(0, L.tries)) run(p.move);
  if (!tried.some((t) => t.v > 0)) push(state).slice(0, L.tries).forEach(run);
  tried.sort((a, b) => b.v - a.v);
  const good = tried.filter((t) => t.v > 0);
  const from = good.length ? good : tried.slice(0, 1);
  const pick = from[Math.floor(Math.random() * Math.min(L.pickFrom, from.length))]?.move ?? fallback(state);

  // A human-sized miss.
  const a = (((Math.random() + Math.random() + Math.random() - 1.5) * L.wobble) / 180) * Math.PI;
  const wobbled = {
    pos: pick.pos,
    dx: pick.dx * Math.cos(a) - pick.dy * Math.sin(a),
    dy: pick.dx * Math.sin(a) + pick.dy * Math.cos(a),
    power: Math.min(1, Math.max(0.05, pick.power + rand(-L.power, L.power))),
  };
  return carromEngine.isValidMove(state, wobbled, me) ? wobbled : pick;
}

function fallback(state: CarromState): CarromMove {
  const side = sideOf(state, state.turn);
  const [dx, dy] = FORWARD[side];
  return { pos: freePos(state, side), dx, dy, power: 0.5 };
}

/**
 * 8-Ball Pool rules (casual): plain TypeScript, no React or browser code, so
 * the room server runs the same engine and replays every shot as referee.
 *
 * - Solids 1–7, stripes 9–15, the black 8. The table is open after the break;
 *   the first ball potted in a legal shot after that sets the groups.
 * - Fouls (cue ball potted, nothing hit, wrong ball first, no cushion after
 *   contact and nothing potted) give the other player ball in hand anywhere.
 * - Pot one of yours and shoot again. With your group cleared, call a pocket
 *   and pot the 8 there to win; potting it early, in another pocket or with a
 *   foul loses. An 8 potted on the break goes back on the foot spot.
 */
import type { GameEngine, GameResult, Player, PlayerId, SetupOptions } from "../types";
import { BALL_R, FOOT_X, HEAD_X, MID_Y, POCKETS, TABLE_W, canPlaceCue, rack, shotMs, simulate, type Ball } from "./physics";

export type Group = "solids" | "stripes";
export type Foul = "scratch" | "no-hit" | "wrong-first" | "no-rail";
export type Seat = 0 | 1;

export interface PoolMove {
  /** Where the cue ball goes first, only with ball in hand. */
  cue?: { x: number; y: number };
  dx: number;
  dy: number;
  power: number;
  top: number;
  side: number;
  /** The called pocket (0–5), only when shooting at the 8. */
  pocket?: number;
}

export interface LastShot {
  by: Seat;
  /** The table just before the shot (cue ball already placed). */
  before: Ball[];
  move: PoolMove;
  potted: { n: number; pocket: number }[];
  foul: Foul | null;
  steps: number;
  /** The shooter goes again. */
  again: boolean;
  /** The group the shooter got with this shot. */
  assigned: Group | null;
  eight: "won" | "lost" | "respotted" | null;
}

export interface PoolState {
  players: [PlayerId, PlayerId];
  balls: Ball[];
  turn: Seat;
  groups: [Group | null, Group | null];
  /** Ball in hand for the shooter: behind the head line for the break, else anywhere. */
  inHand: "kitchen" | "anywhere" | null;
  broken: boolean;
  winner: Seat | null;
  shots: number;
  last: LastShot | null;
}

export const groupOf = (n: number): Group | null => (n >= 1 && n <= 7 ? "solids" : n >= 9 && n <= 15 ? "stripes" : null);

const other = (s: Seat): Seat => (s === 0 ? 1 : 0);

/** Balls of `seat`'s group still on the table (7 before groups are set). */
export function ballsLeft(state: PoolState, seat: Seat) {
  const g = state.groups[seat];
  if (!g) return 7;
  return state.balls.filter((b) => groupOf(b.n) === g && b.pocket === null).length;
}

/** Whether `seat` is shooting at the 8 (their group is cleared). */
export function onEight(state: PoolState, seat: Seat) {
  return state.groups[seat] !== null && ballsLeft(state, seat) === 0;
}

/** Which balls `seat` must hit first this shot. */
export function targets(state: PoolState, seat: Seat): number[] {
  const live = state.balls.filter((b) => b.pocket === null && b.n !== 0).map((b) => b.n);
  if (!state.broken) return live;
  if (onEight(state, seat)) return [8];
  const g = state.groups[seat];
  return live.filter((n) => (g ? groupOf(n) === g : n !== 8));
}

/** A free spot for the cue ball when it must be placed (shown before the player moves it). */
export function defaultCueSpot(state: PoolState): { x: number; y: number } {
  const cue = state.balls.find((b) => b.n === 0)!;
  const kitchen = state.inHand === "kitchen";
  const tries: { x: number; y: number }[] = [];
  if (cue.pocket === null) tries.push({ x: cue.x, y: cue.y });
  tries.push({ x: HEAD_X - 15, y: MID_Y });
  for (let dx = 0; dx <= 40; dx += 4) for (const dy of [0, -10, 10, -20, 20, -30, 30]) tries.push({ x: HEAD_X - 15 - dx, y: MID_Y + dy });
  for (const t of tries) if (canPlaceCue(state.balls, t.x, t.y, kitchen)) return t;
  return { x: BALL_R * 2, y: BALL_R * 2 };
}

function isNum(v: unknown, lo: number, hi: number): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
}

/** Keep only the fields a move may have (moves arrive from the network online). */
function cleanMove(m: PoolMove): PoolMove {
  const out: PoolMove = { dx: m.dx, dy: m.dy, power: m.power, top: m.top, side: m.side };
  if (m.cue) out.cue = { x: m.cue.x, y: m.cue.y };
  if (m.pocket !== undefined) out.pocket = m.pocket;
  return out;
}

export const poolEngine: GameEngine<PoolState, PoolMove> = {
  setup(players: Player[], options?: SetupOptions): PoolState {
    const first = ((options?.firstSeat ?? 0) % 2) as Seat;
    return {
      players: [players[0].id, players[1].id],
      balls: rack(),
      turn: first,
      groups: [null, null],
      inHand: "kitchen",
      broken: false,
      winner: null,
      shots: 0,
      last: null,
    };
  },

  currentPlayer(state) {
    return state.winner === null ? state.players[state.turn] : null;
  },

  isValidMove(state, move, by) {
    if (state.winner !== null || by !== state.players[state.turn]) return false;
    if (typeof move !== "object" || move === null) return false;
    const m = move as unknown as Record<string, unknown>;
    if (!isNum(m.dx, -1000, 1000) || !isNum(m.dy, -1000, 1000) || m.dx * m.dx + m.dy * m.dy < 1e-9) return false;
    if (!isNum(m.power, 0, 1) || !isNum(m.top, -1, 1) || !isNum(m.side, -1, 1) || m.top * m.top + m.side * m.side > 1.0001) return false;
    if (state.inHand) {
      const cue = m.cue as Record<string, unknown> | undefined;
      if (typeof cue !== "object" || cue === null || !isNum(cue.x, 0, TABLE_W) || !isNum(cue.y, 0, 1000)) return false;
      if (!canPlaceCue(state.balls, cue.x, cue.y, state.inHand === "kitchen")) return false;
    } else if (m.cue !== undefined) return false;
    if (state.broken && onEight(state, state.turn)) {
      if (!Number.isInteger(m.pocket) || (m.pocket as number) < 0 || (m.pocket as number) >= POCKETS.length) return false;
    } else if (m.pocket !== undefined) return false;
    return true;
  },

  applyMove(state, move, by) {
    if (!poolEngine.isValidMove(state, move, by)) return state;
    const seat = state.turn;
    const m = cleanMove(move);
    const before = state.balls.map((b) => (b.n === 0 && m.cue ? { n: 0, x: m.cue.x, y: m.cue.y, pocket: null } : { ...b }));
    const wasOnEight = state.broken && onEight(state, seat);
    const sim = simulate(before, m);
    const isBreak = !state.broken;
    const potted = sim.potted;
    const scratch = potted.some((p) => p.n === 0);
    const mine = state.groups[seat];

    let foul: Foul | null = null;
    if (scratch) foul = "scratch";
    else if (sim.firstHit === null) foul = "no-hit";
    else if (!isBreak) {
      const first = sim.firstHit;
      const wrong = wasOnEight ? first !== 8 : mine ? groupOf(first) !== mine : first === 8;
      if (wrong) foul = "wrong-first";
      else if (!sim.railAfterHit && potted.length === 0) foul = "no-rail";
    }

    let balls = sim.balls;
    let groups: [Group | null, Group | null] = [state.groups[0], state.groups[1]];
    let winner: Seat | null = null;
    let eight: LastShot["eight"] = null;
    let assigned: Group | null = null;

    const eightIn = potted.find((p) => p.n === 8);
    if (eightIn) {
      if (isBreak) {
        balls = respotEight(balls);
        eight = "respotted";
      } else if (wasOnEight && !foul && eightIn.pocket === m.pocket) {
        winner = seat;
        eight = "won";
      } else {
        winner = other(seat);
        eight = "lost";
      }
    }

    // The first legal pot on an open table sets the groups.
    if (!isBreak && !foul && !groups[0] && !groups[1]) {
      const first = potted.find((p) => groupOf(p.n) !== null);
      if (first) {
        assigned = groupOf(first.n);
        const rest: Group = assigned === "solids" ? "stripes" : "solids";
        groups = seat === 0 ? [assigned, rest] : [rest, assigned];
      }
    }

    const myGroup = groups[seat];
    const pottedOwn = potted.some((p) => (isBreak || !myGroup ? groupOf(p.n) !== null : groupOf(p.n) === myGroup));
    const again = winner === null && !foul && pottedOwn;

    const last: LastShot = { by: seat, before, move: m, potted, foul, steps: sim.steps, again, assigned, eight };
    return {
      players: state.players,
      balls,
      turn: winner !== null ? seat : again ? seat : other(seat),
      groups,
      inHand: winner === null && foul ? "anywhere" : null,
      broken: true,
      winner,
      shots: state.shots + 1,
      last,
    };
  },

  getResult(state): GameResult {
    return state.winner === null ? { status: "playing" } : { status: "win", winners: [state.players[state.winner]] };
  },
};

/** Put the 8 back on the foot spot, or the nearest free spot behind it. */
function respotEight(balls: Ball[]): Ball[] {
  let x = FOOT_X;
  const free = (px: number) => balls.every((b) => b.n === 8 || b.pocket !== null || (b.x - px) * (b.x - px) + (b.y - MID_Y) * (b.y - MID_Y) >= 4 * BALL_R * BALL_R);
  while (x < TABLE_W - BALL_R && !free(x)) x += 0.5;
  return balls.map((b) => (b.n === 8 ? { n: 8, x, y: MID_Y, pocket: null } : b));
}

/** How long the board needs to show the last shot. */
export const lastShotMs = (state: PoolState) => (state.last ? shotMs(state.last.steps) : 0);

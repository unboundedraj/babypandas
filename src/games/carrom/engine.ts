/**
 * Carrom rules (casual): plain TypeScript, no React or browser code, so the
 * room server runs the same engine and replays every flick as referee.
 *
 * - Two players, or four in two teams of partners sitting opposite. The team
 *   that breaks has the nine white men, the other the nine black.
 * - Pocket one of your own and shoot again. A rival's man stays pocketed but
 *   doesn't earn another turn.
 * - The queen may be pocketed once your side has pocketed a man, and must be
 *   covered: pocket one of your own in the same or the next shot, or she goes
 *   back to the centre. A side can't finish until the queen is covered.
 * - Pocketing the striker is a foul: your men from that shot come back, plus
 *   one more, and the turn passes.
 * - "board": clearing your men wins. "points": the winner of each board scores
 *   the rival men left, plus 3 for the queen while under 22; first to 25.
 */
import type { GameEngine, GameResult, Player, PlayerId, SetupOptions } from "../types";
import { BASE_MAX, BASE_MIN, BOARD, FORWARD, STRIKER_R, centreSpot, isFree, layout, shotMs, simulate, strikerAt, type Disc, type Side } from "./physics";

export type Variant = "board" | "points";
export type Team = 0 | 1;
export type Colour = "white" | "black";

export const TARGET = 25;
const QUEEN_POINTS = 3;
const QUEEN_LIMIT = 22;

export interface CarromMove {
  /** Striker position along the baseline, from the player's left (BASE_MIN–BASE_MAX). */
  pos: number;
  dx: number;
  dy: number;
  power: number;
}

export interface LastShot {
  by: number;
  /** The board just before the flick, striker first. */
  before: Disc[];
  move: CarromMove;
  /** Men pocketed (not the striker). */
  pocketed: number[];
  foul: boolean;
  /** Men put back in the centre. */
  returned: number[];
  queen: "pocketed" | "covered" | "returned" | null;
  again: boolean;
  steps: number;
  /** Set when this shot ended a board. */
  board: { team: Team; points: number; queen: boolean } | null;
}

export interface CarromState {
  players: PlayerId[];
  variant: Variant;
  discs: Disc[];
  /** Seat shooting now. */
  turn: number;
  /** Seat that broke this board. */
  opener: number;
  /** The queen: on the board, pocketed but not covered, or covered by a team. */
  queen: "board" | "pending" | Team;
  points: [number, number];
  boardNo: number;
  winner: Team | null;
  shots: number;
  last: LastShot | null;
}

export const colourOfMan = (n: number): Colour | null => (n >= 2 && n <= 10 ? "white" : n >= 11 && n <= 19 ? "black" : null);
/** Partners sit opposite, so teams alternate round the table. */
export const teamOf = (seat: number) => (seat % 2) as Team;
export const sideOf = (state: CarromState, seat: number) => (state.players.length === 4 ? seat : seat * 2) as Side;
export const colourOf = (state: CarromState, team: Team): Colour => (team === teamOf(state.opener) ? "white" : "black");
const rival = (t: Team): Team => (t === 0 ? 1 : 0);

export function menLeft(discs: readonly Disc[], colour: Colour) {
  return discs.filter((d) => !d.in && colourOfMan(d.n) === colour).length;
}

export const canPlace = (state: CarromState, side: Side, pos: number) => {
  const p = strikerAt(side, pos);
  return isFree(state.discs, p.x, p.y, STRIKER_R);
};

/** The free striker spot nearest `want` (or `want` itself if the whole baseline is blocked). */
export function freePos(state: CarromState, side: Side, want = BOARD / 2): number {
  const w = Math.min(BASE_MAX, Math.max(BASE_MIN, want));
  for (let k = 0; k <= (BASE_MAX - BASE_MIN) * 2; k++) {
    for (const pos of [w + k / 2, w - k / 2]) if (pos >= BASE_MIN && pos <= BASE_MAX && canPlace(state, side, pos)) return pos;
  }
  return w;
}

const isNum = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

/** Put these men back, as near the centre as they fit. */
function putBack(discs: Disc[], men: readonly number[]): Disc[] {
  let out = discs;
  for (const n of men) {
    const spot = centreSpot(out);
    out = out.map((d) => (d.n === n ? { n, x: spot.x, y: spot.y, in: false } : d));
  }
  return out;
}

export const carromEngine: GameEngine<CarromState, CarromMove> = {
  setup(players: Player[], options?: SetupOptions): CarromState {
    const first = (options?.firstSeat ?? 0) % players.length;
    return {
      players: players.map((p) => p.id),
      variant: options?.variant === "points" ? "points" : "board",
      discs: layout(),
      turn: first,
      opener: first,
      queen: "board",
      points: [0, 0],
      boardNo: 1,
      winner: null,
      shots: 0,
      last: null,
    };
  },

  currentPlayer: (state) => (state.winner === null ? state.players[state.turn] : null),

  isValidMove(state, move, by) {
    if (state.winner !== null || by !== state.players[state.turn]) return false;
    if (typeof move !== "object" || move === null) return false;
    if (!isNum(move.pos, BASE_MIN, BASE_MAX) || !isNum(move.dx, -1000, 1000) || !isNum(move.dy, -1000, 1000) || !isNum(move.power, 0, 1)) return false;
    const side = sideOf(state, state.turn);
    // The striker is shot forwards, away from the player.
    const [fx, fy] = FORWARD[side];
    if (move.dx * fx + move.dy * fy <= 1e-6) return false;
    return canPlace(state, side, move.pos) || !canPlace(state, side, freePos(state, side));
  },

  applyMove(state, move, by) {
    if (!carromEngine.isValidMove(state, move, by)) return state;
    const seat = state.turn;
    const team = teamOf(seat);
    const mine = colourOf(state, team);
    const theirs = colourOf(state, rival(team));
    const m: CarromMove = { pos: move.pos, dx: move.dx, dy: move.dy, power: move.power };
    const at = strikerAt(sideOf(state, seat), m.pos);
    const before: Disc[] = [{ n: 0, x: at.x, y: at.y, in: false }, ...state.discs];
    const sim = simulate(before, m);

    const foul = sim.pocketed.includes(0);
    const pocketed = sim.pocketed.filter((n) => n !== 0);
    const own = pocketed.filter((n) => colourOfMan(n) === mine);
    const hitQueen = pocketed.includes(1);
    const hadOwn = menLeft(state.discs, mine) < 9;
    let discs = sim.discs.filter((d) => d.n !== 0);
    let queen = state.queen;
    let queenNote: LastShot["queen"] = null;
    const returned: number[] = [];
    const back = (men: number[]) => {
      discs = putBack(discs, men);
      returned.push(...men);
    };

    if (foul) {
      // Your men from this shot come back, plus one pocketed earlier.
      const earlier = state.discs.find((d) => d.in && colourOfMan(d.n) === mine);
      back(earlier ? [...own, earlier.n] : own);
      if (hitQueen || queen === "pending") {
        back([1]);
        queen = "board";
        queenNote = "returned";
      }
    } else if (hitQueen) {
      if (own.length) {
        queen = team;
        queenNote = "covered";
      } else if (hadOwn) {
        queen = "pending";
        queenNote = "pocketed";
      } else {
        back([1]);
        queenNote = "returned";
      }
    } else if (queen === "pending") {
      if (own.length) {
        queen = team;
        queenNote = "covered";
      } else {
        back([1]);
        queen = "board";
        queenNote = "returned";
      }
    }

    // Nobody finishes before the queen is covered: the last man comes back.
    const queenDone = queen === 0 || queen === 1;
    let heldBack = false;
    let boardWinner: Team | null = null;
    for (const t of [team, rival(team)] as const) {
      const colour = t === team ? mine : theirs;
      if (boardWinner !== null || menLeft(discs, colour) > 0) continue;
      if (queenDone) boardWinner = t;
      else {
        const man = [...pocketed].reverse().find((n) => colourOfMan(n) === colour);
        if (man !== undefined) back([man]);
        if (t === team) heldBack = true;
      }
    }

    const again = boardWinner === null && !foul && !heldBack && (own.length > 0 || queenNote === "pocketed");
    const base = { by: seat, before, move: m, pocketed, foul, returned, queen: queenNote, again, steps: sim.steps };
    const shots = state.shots + 1;

    if (boardWinner === null) {
      return { ...state, discs, queen, turn: again ? seat : (seat + 1) % state.players.length, shots, last: { ...base, board: null } };
    }

    const gotQueen = queen === boardWinner;
    const bonus = gotQueen && state.points[boardWinner] < QUEEN_LIMIT;
    const scored = menLeft(discs, colourOf(state, rival(boardWinner))) + (bonus ? QUEEN_POINTS : 0);
    const points: [number, number] = [state.points[0], state.points[1]];
    points[boardWinner] += scored;
    const last: LastShot = { ...base, board: { team: boardWinner, points: scored, queen: bonus } };
    if (state.variant === "board" || points[boardWinner] >= TARGET) return { ...state, discs, queen, points, winner: boardWinner, shots, last };
    // The next board: the next seat breaks, and so has white.
    const opener = (state.opener + 1) % state.players.length;
    return { ...state, discs: layout(), queen: "board", points, turn: opener, opener, boardNo: state.boardNo + 1, shots, last };
  },

  getResult(state): GameResult {
    if (state.winner === null) return { status: "playing" };
    return { status: "win", winners: state.players.filter((_, seat) => teamOf(seat) === state.winner) };
  },
};

export const lastShotMs = (state: CarromState) => (state.last ? shotMs(state.last.steps) : 0);

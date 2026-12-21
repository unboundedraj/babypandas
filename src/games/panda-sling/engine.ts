/**
 * Panda Sling rules: a castle duel for two, plain TypeScript with no React or
 * browser code, so the room server runs the same engine and replays every
 * shot as referee.
 *
 * - Both sides get the same castle, mirrored, with three pandas in it.
 * - Take turns slinging a stone at the rival castle. Boulders never run out;
 *   each player also has two Triples and two Crackers a round.
 * - Knock out all three rival pandas to win. After 12 shots each, whoever has
 *   more pandas standing wins; level is a draw.
 */
import type { GameEngine, GameResult, Player, PlayerId, SetupOptions } from "../types";
import { CASTLES, buildCastles } from "./castles";
import { facing, shotMs, simulate, type Ammo, type Body, type Side } from "./physics";

export const SHOTS_EACH = 12;
export const SPECIALS = 2;
export const PANDAS = 3;

export interface SlingMove {
  /** The way the stone flies (y down), forwards from the shooter. */
  dx: number;
  dy: number;
  power: number;
  ammo: Ammo;
}

export interface LastShot {
  by: Side;
  before: Body[];
  move: SlingMove;
  /** Pandas knocked out, by side. */
  kos: [number, number];
  broken: number;
  steps: number;
}

export interface SlingState {
  players: [PlayerId, PlayerId];
  castle: number;
  bodies: Body[];
  turn: Side;
  shots: number;
  left: [Record<"triple" | "cracker", number>, Record<"triple" | "cracker", number>];
  winner: Side | "draw" | null;
  last: LastShot | null;
}

export const pandasLeft = (state: SlingState, side: Side) => state.bodies.filter((b) => b.kind === "panda" && b.side === side).length;
export const ammoLeft = (state: SlingState, side: Side, ammo: Ammo) => (ammo === "boulder" ? Infinity : state.left[side][ammo]);
export const shotsLeft = (state: SlingState) => SHOTS_EACH * 2 - state.shots;

const isNum = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

export const slingEngine: GameEngine<SlingState, SlingMove> = {
  setup(players: Player[], options?: SetupOptions): SlingState {
    const castle = Math.floor(Math.random() * CASTLES.length);
    return {
      players: [players[0].id, players[1].id],
      castle,
      bodies: buildCastles(castle),
      turn: ((options?.firstSeat ?? 0) % 2) as Side,
      shots: 0,
      left: [
        { triple: SPECIALS, cracker: SPECIALS },
        { triple: SPECIALS, cracker: SPECIALS },
      ],
      winner: null,
      last: null,
    };
  },

  currentPlayer: (state) => (state.winner === null ? state.players[state.turn] : null),

  isValidMove(state, move, by) {
    if (state.winner !== null || by !== state.players[state.turn]) return false;
    if (typeof move !== "object" || move === null) return false;
    if (!isNum(move.dx, -1000, 1000) || !isNum(move.dy, -1000, 1000) || !isNum(move.power, 0, 1)) return false;
    if (move.dx * facing(state.turn) <= 1e-6) return false;
    return (move.ammo === "boulder" || move.ammo === "triple" || move.ammo === "cracker") && ammoLeft(state, state.turn, move.ammo) > 0;
  },

  applyMove(state, move, by) {
    if (!slingEngine.isValidMove(state, move, by)) return state;
    const side = state.turn;
    const m: SlingMove = { dx: move.dx, dy: move.dy, power: move.power, ammo: move.ammo };
    const sim = simulate(state.bodies, { side, ...m });
    const shots = state.shots + 1;
    const left: SlingState["left"] = [{ ...state.left[0] }, { ...state.left[1] }];
    if (m.ammo !== "boulder") left[side][m.ammo]--;
    const next: SlingState = {
      ...state,
      bodies: sim.bodies,
      turn: side === 0 ? 1 : 0,
      shots,
      left,
      last: { by: side, before: state.bodies, move: m, kos: sim.kos, broken: sim.broken, steps: sim.steps },
    };
    const [a, b] = [pandasLeft(next, 0), pandasLeft(next, 1)];
    if (a === 0 || b === 0 || shots >= SHOTS_EACH * 2) next.winner = a === b ? "draw" : a > b ? 0 : 1;
    return next;
  },

  getResult(state): GameResult {
    if (state.winner === null) return { status: "playing" };
    return state.winner === "draw" ? { status: "draw" } : { status: "win", winners: [state.players[state.winner]] };
  },
};

export const lastShotMs = (state: SlingState) => (state.last ? shotMs(state.last.steps) : 0);

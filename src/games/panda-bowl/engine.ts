/**
 * Panda Bowl rules: ten-pin bowling for 1–4, plain TypeScript, so the room
 * server runs the same engine and replays every roll as referee.
 *
 * - Ten frames each, two rolls a frame. A strike (all ten with the first
 *   roll) scores 10 plus the next two rolls; a spare (all ten with two)
 *   scores 10 plus the next roll. The tenth frame gives one or two bonus
 *   rolls after a strike or spare. Best possible: 300.
 * - Players bowl whole frames in turn. Highest total wins; a tie is shared.
 */
import type { GameEngine, GameResult, Player, PlayerId, SetupOptions } from "../types";
import { START_MAX, rack, roll, rollMs, type Pin, type Roll } from "./physics";

export const FRAMES = 10;

export interface LastRoll {
  by: number;
  before: Pin[];
  move: Roll;
  knocked: number[];
  gutter: boolean;
  steps: number;
  /** "strike" / "spare" when that roll made one. */
  mark: "strike" | "spare" | null;
}

export interface BowlState {
  players: PlayerId[];
  /** Pins knocked by each roll, per player. */
  rolls: number[][];
  turn: number;
  /** Pins standing for the current roll. */
  pins: Pin[];
  last: LastRoll | null;
  over: boolean;
  shots: number;
}

/** Frame scores so far (null while a frame waits for bonus rolls) and the running total. */
export function frames(rolls: number[]): { marks: string[][]; scores: (number | null)[]; total: number; done: boolean } {
  const marks: string[][] = [];
  const scores: (number | null)[] = [];
  let i = 0;
  let total = 0;
  for (let f = 0; f < FRAMES; f++) {
    if (i >= rolls.length) break;
    const a = rolls[i];
    if (f < FRAMES - 1) {
      if (a === 10) {
        marks.push(["X"]);
        const bonus = rolls.slice(i + 1, i + 3);
        scores.push(bonus.length === 2 ? (total += 10 + bonus[0] + bonus[1]) : null);
        i += 1;
        continue;
      }
      const b = rolls[i + 1];
      if (b === undefined) {
        marks.push([mark(a)]);
        scores.push(null);
        i += 1;
        break;
      }
      if (a + b === 10) {
        marks.push([mark(a), "/"]);
        const bonus = rolls[i + 2];
        scores.push(bonus !== undefined ? (total += 10 + bonus) : null);
      } else {
        marks.push([mark(a), mark(b)]);
        scores.push((total += a + b));
      }
      i += 2;
    } else {
      // The tenth frame: up to three rolls.
      const t = rolls.slice(i, i + 3);
      const m: string[] = [];
      t.forEach((v, k) => {
        const prev = t[k - 1];
        const fresh = k === 0 || prev === 10 || (k === 2 && t[0] + t[1] === 10 && t[0] !== 10);
        m.push(v === 10 && fresh ? "X" : !fresh && prev + v === 10 ? "/" : mark(v));
      });
      marks.push(m);
      const finished = t.length === 3 || (t.length === 2 && t[0] + t[1] < 10);
      scores.push(finished ? (total += t.reduce((s, v) => s + v, 0)) : null);
      i += t.length;
    }
  }
  const done = scores.length === FRAMES && scores[FRAMES - 1] !== null;
  return { marks, scores, total: scores.reduce<number>((s, v) => (v === null ? s : v), 0), done };
}

const mark = (v: number) => (v === 0 ? "-" : String(v));

/** Which frame (0–9) and ball (0–2) the player is on. */
export function position(rolls: number[]): { frame: number; ball: number } {
  let i = 0;
  for (let f = 0; f < FRAMES - 1; f++) {
    if (i >= rolls.length) return { frame: f, ball: 0 };
    if (rolls[i] === 10) {
      i += 1;
      continue;
    }
    if (i + 1 >= rolls.length) return { frame: f, ball: 1 };
    i += 2;
  }
  return { frame: FRAMES - 1, ball: rolls.length - i };
}

/** Whether a fresh rack is due for this player's next roll. */
function freshRack(rolls: number[]): boolean {
  const { frame, ball } = position(rolls);
  if (ball === 0) return true;
  const t = rolls.slice(rolls.length - ball);
  if (frame < FRAMES - 1) return false;
  if (ball === 1) return t[0] === 10;
  return t[0] + t[1] === 10 || t[1] === 10 || (t[0] === 10 && t[1] === 10);
}

const isNum = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

export const bowlEngine: GameEngine<BowlState, Roll> = {
  setup(players: Player[], options?: SetupOptions): BowlState {
    return {
      players: players.map((p) => p.id),
      rolls: players.map(() => []),
      turn: (options?.firstSeat ?? 0) % players.length,
      pins: rack(),
      last: null,
      over: false,
      shots: 0,
    };
  },

  currentPlayer: (state) => (state.over ? null : state.players[state.turn]),

  isValidMove(state, move, by) {
    if (state.over || by !== state.players[state.turn] || !move || typeof move !== "object") return false;
    return isNum(move.x, -START_MAX, START_MAX) && isNum(move.dx, -1, 1) && isNum(move.dy, 0.2, 1) && isNum(move.power, 0, 1) && isNum(move.hook, -1, 1);
  },

  applyMove(state, move, by) {
    if (!bowlEngine.isValidMove(state, move, by)) return state;
    const seat = state.turn;
    const m: Roll = { x: move.x, dx: move.dx, dy: move.dy, power: move.power, hook: move.hook };
    const result = roll(state.pins, m);
    const count = result.knocked.length;
    const mine = [...state.rolls[seat], count];
    const rolls = state.rolls.map((r, i) => (i === seat ? mine : r));
    const before = position(state.rolls[seat]);
    const after = position(mine);
    const strike = count === 10 && state.pins.length === 10;
    const spare = !strike && result.standing.length === 0;
    const last: LastRoll = { by: seat, before: state.pins, move: m, knocked: result.knocked, gutter: result.gutter, steps: result.steps, mark: strike ? "strike" : spare ? "spare" : null };
    const shots = state.shots + 1;

    // Still this player's frame (second ball, or tenth-frame bonus balls)?
    const sameFrame = after.frame === before.frame && !frames(mine).done;
    if (sameFrame) return { ...state, rolls, pins: freshRack(mine) ? rack() : result.standing, last, shots };
    // Frame over: next player (who has frames left).
    const n = state.players.length;
    for (let k = 1; k <= n; k++) {
      const next = (seat + k) % n;
      if (!frames(rolls[next]).done) return { ...state, rolls, turn: next, pins: rack(), last, shots };
    }
    return { ...state, rolls, pins: rack(), last, over: true, shots };
  },

  getResult(state): GameResult {
    if (!state.over) return { status: "playing" };
    const totals = state.rolls.map((r) => frames(r).total);
    const best = Math.max(...totals);
    const winners = state.players.filter((_, i) => totals[i] === best);
    return winners.length === state.players.length && state.players.length > 1 ? { status: "draw" } : { status: "win", winners };
  },
};

export const lastRollMs = (state: BowlState) => (state.last ? rollMs(state.last.steps) : 0);

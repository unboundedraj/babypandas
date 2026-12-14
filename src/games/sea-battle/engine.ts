/**
 * Sea Battle rules (the classic hidden-fleet grid game). Plain TypeScript:
 * no React, no browser APIs, never mutates a state, so it also runs on the
 * room server.
 *
 * Grid: 10×10, columns A–J, rows 1–10; a cell is `row * 10 + col`.
 * Phases: both players place a fleet (in any order), then take turns firing.
 * Secrets: `viewFor` hides a rival's ships until they are sunk.
 */
import type { GameEngine, GameResult, Player, PlayerId, SetupOptions } from "../types";

export const SIZE = 10;
export const CELLS = SIZE * SIZE;
export const COLUMNS = "ABCDEFGHIJ";

export const FLEET = [
  { name: "Carrier", size: 5 },
  { name: "Battleship", size: 4 },
  { name: "Cruiser", size: 3 },
  { name: "Submarine", size: 3 },
  { name: "Destroyer", size: 2 },
] as const;
export type ShipName = (typeof FLEET)[number]["name"];

export interface Ship {
  name: ShipName;
  /** Cells in order along the ship. */
  cells: number[];
}

export type Mark = "miss" | "hit";
export type Seat = 0 | 1;

export interface SeaBattleState {
  players: [PlayerId, PlayerId];
  firstSeat: Seat;
  phase: "placing" | "battle" | "over";
  /** Each seat's fleet; null until placed. In a hidden view, only sunk ships are listed. */
  fleets: [Ship[] | null, Ship[] | null];
  /** Shots received on each seat's grid: marks[seat][cell]. */
  marks: [(Mark | null)[], (Mark | null)[]];
  /** Ships sunk on each seat's grid, in order. */
  sunk: [ShipName[], ShipName[]];
  /** Seat to fire next (battle phase). */
  turn: Seat;
  winner: Seat | null;
  lastShot: { by: Seat; cell: number; mark: Mark; sank: ShipName | null } | null;
  moves: number;
}

export type SeaBattleMove = { type: "place"; ships: Ship[] } | { type: "fire"; cell: number };

export const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
export const cellName = (cell: number) => `${COLUMNS[cell % SIZE]}${Math.floor(cell / SIZE) + 1}`;
export const shipSize = (name: ShipName) => FLEET.find((f) => f.name === name)!.size;
const seatOf = (state: SeaBattleState, id: PlayerId): Seat | -1 => state.players.indexOf(id) as Seat | -1;

/** Cells of a ship placed from `start`, going right or down; null if it runs off the grid. */
export function shipCells(start: number, size: number, vertical: boolean): number[] | null {
  const row = Math.floor(start / SIZE);
  const col = start % SIZE;
  if (vertical ? row + size > SIZE : col + size > SIZE) return null;
  return Array.from({ length: size }, (_, i) => start + i * (vertical ? SIZE : 1));
}

/** A complete, legal fleet: every ship once, straight, on the grid, no overlaps. */
export function isValidFleet(ships: unknown): ships is Ship[] {
  if (!Array.isArray(ships) || ships.length !== FLEET.length) return false;
  const used = new Set<number>();
  const names = new Set<string>();
  for (const ship of ships as Partial<Ship>[]) {
    if (!ship || typeof ship !== "object") return false;
    const spec = FLEET.find((f) => f.name === ship.name);
    if (!spec || names.has(spec.name) || !Array.isArray(ship.cells) || ship.cells.length !== spec.size) return false;
    names.add(spec.name);
    const cells = ship.cells;
    if (!cells.every((c) => Number.isInteger(c) && c >= 0 && c < CELLS)) return false;
    const vertical = cells.length > 1 && cells[1] - cells[0] === SIZE;
    const expected = shipCells(cells[0], spec.size, vertical);
    if (!expected || expected.some((c, i) => c !== cells[i])) return false;
    for (const c of cells) {
      if (used.has(c)) return false;
      used.add(c);
    }
  }
  return true;
}

export const shipsLeft = (state: SeaBattleState, seat: Seat) => FLEET.length - state.sunk[seat].length;

export const seaBattleEngine: GameEngine<SeaBattleState, SeaBattleMove> & {
  canAct(state: SeaBattleState, by: PlayerId): boolean;
  viewFor(state: SeaBattleState, by: PlayerId | null): SeaBattleState;
} = {
  setup(players: Player[], options?: SetupOptions): SeaBattleState {
    if (players.length !== 2) throw new Error("Sea Battle needs exactly 2 players");
    return {
      players: [players[0].id, players[1].id],
      firstSeat: options?.firstSeat === 1 ? 1 : 0,
      phase: "placing",
      fleets: [null, null],
      marks: [Array(CELLS).fill(null), Array(CELLS).fill(null)],
      sunk: [[], []],
      turn: options?.firstSeat === 1 ? 1 : 0,
      winner: null,
      lastShot: null,
      moves: 0,
    };
  },

  /** Placing: the first player (from `firstSeat`) still to place; battle: the shooter. */
  currentPlayer(state) {
    if (state.phase === "over") return null;
    if (state.phase === "placing") {
      const order: Seat[] = [state.firstSeat, other(state.firstSeat)];
      const seat = order.find((s) => state.fleets[s] === null);
      return seat === undefined ? null : state.players[seat];
    }
    return state.players[state.turn];
  },

  canAct(state, by) {
    const seat = seatOf(state, by);
    if (seat < 0) return false;
    if (state.phase === "placing") return state.fleets[seat as Seat] === null;
    return state.phase === "battle" && state.turn === seat;
  },

  isValidMove(state, move, by) {
    if (!move || typeof move !== "object" || !this.canAct(state, by)) return false;
    const seat = seatOf(state, by) as Seat;
    if (move.type === "place") return state.phase === "placing" && isValidFleet(move.ships);
    if (move.type === "fire") {
      const { cell } = move;
      return state.phase === "battle" && Number.isInteger(cell) && cell >= 0 && cell < CELLS && state.marks[other(seat)][cell] === null;
    }
    return false;
  },

  applyMove(state, move, by) {
    if (!this.isValidMove(state, move, by)) throw new Error(`Invalid move by ${by}`);
    const seat = seatOf(state, by) as Seat;
    if (move.type === "place") {
      const fleets = state.fleets.slice() as SeaBattleState["fleets"];
      fleets[seat] = move.ships.map((s) => ({ name: s.name, cells: s.cells.slice() }));
      const ready = fleets[0] !== null && fleets[1] !== null;
      return { ...state, fleets, phase: ready ? "battle" : "placing", turn: state.firstSeat, moves: state.moves + 1 };
    }
    const target = other(seat);
    const fleet = state.fleets[target]!;
    const ship = fleet.find((s) => s.cells.includes(move.cell)) ?? null;
    const grid = state.marks[target].slice();
    grid[move.cell] = ship ? "hit" : "miss";
    const marks = state.marks.slice() as SeaBattleState["marks"];
    marks[target] = grid;
    const sankShip = ship && ship.cells.every((c) => grid[c] === "hit") ? ship.name : null;
    const sunk = state.sunk.slice() as SeaBattleState["sunk"];
    if (sankShip) sunk[target] = [...sunk[target], sankShip];
    const won = sunk[target].length === FLEET.length;
    return {
      ...state,
      marks,
      sunk,
      phase: won ? "over" : "battle",
      winner: won ? seat : null,
      turn: won ? state.turn : target,
      lastShot: { by: seat, cell: move.cell, mark: ship ? "hit" : "miss", sank: sankShip },
      moves: state.moves + 1,
    };
  },

  getResult(state): GameResult {
    return state.winner === null ? { status: "playing" } : { status: "win", winners: [state.players[state.winner]] };
  },

  /** A rival's ships stay hidden until sunk; everything is shown once the game is over. */
  viewFor(state, by) {
    if (state.phase === "over") return state;
    const seat = by === null ? -1 : seatOf(state, by);
    const hide = (s: Seat) => {
      const fleet = state.fleets[s];
      return s === seat || fleet === null ? fleet : fleet.filter((ship) => state.sunk[s].includes(ship.name));
    };
    return { ...state, fleets: [hide(0), hide(1)] };
  },
};

/** A random legal fleet (for the Random Fleet button and the bot). `random` returns [0, 1). */
export function randomFleet(random: () => number = Math.random): Ship[] {
  for (;;) {
    const used = new Set<number>();
    const ships: Ship[] = [];
    for (const spec of FLEET) {
      let placed = false;
      for (let tries = 0; tries < 200 && !placed; tries++) {
        const cells = shipCells(Math.floor(random() * CELLS), spec.size, random() < 0.5);
        if (cells && cells.every((c) => !used.has(c))) {
          cells.forEach((c) => used.add(c));
          ships.push({ name: spec.name, cells });
          placed = true;
        }
      }
      if (!placed) break;
    }
    if (ships.length === FLEET.length) return ships;
  }
}

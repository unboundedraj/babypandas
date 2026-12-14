import { describe, expect, it } from "vitest";
import type { Player } from "../types";
import { seaBattleBot } from "./bot";
import { CELLS, FLEET, isValidFleet, randomFleet, seaBattleEngine as E, shipCells, type SeaBattleState, type Ship } from "./engine";

const players: Player[] = [
  { id: "a", name: "Ana", color: "player-1" },
  { id: "b", name: "Ben", color: "player-2" },
];

/** Every ship in its own row, from column A: Carrier on row 1, Battleship row 3, … */
const rowsFleet = (): Ship[] => FLEET.map((f, i) => ({ name: f.name, cells: shipCells(i * 20, f.size, false)! }));

function battle(first: 0 | 1 = 0) {
  let s = E.setup(players, { firstSeat: first });
  s = E.applyMove(s, { type: "place", ships: rowsFleet() }, "a");
  s = E.applyMove(s, { type: "place", ships: rowsFleet() }, "b");
  return s;
}

describe("Sea Battle engine", () => {
  it("both players may place, in any order, then the first seat fires", () => {
    let s = E.setup(players, { firstSeat: 1 });
    expect(s.phase).toBe("placing");
    expect(E.canAct(s, "a") && E.canAct(s, "b")).toBe(true);
    expect(E.currentPlayer(s)).toBe("b");
    s = E.applyMove(s, { type: "place", ships: rowsFleet() }, "a");
    expect(E.canAct(s, "a")).toBe(false);
    expect(E.isValidMove(s, { type: "place", ships: rowsFleet() }, "a")).toBe(false);
    s = E.applyMove(s, { type: "place", ships: randomFleet() }, "b");
    expect(s.phase).toBe("battle");
    expect(E.currentPlayer(s)).toBe("b");
    expect(E.isValidMove(s, { type: "fire", cell: 0 }, "a")).toBe(false);
  });

  it("rejects broken fleets", () => {
    const f = rowsFleet();
    expect(isValidFleet(f)).toBe(true);
    expect(isValidFleet(f.slice(1))).toBe(false); // missing a ship
    expect(isValidFleet([...f.slice(1), { ...f[1] }])).toBe(false); // duplicate
    expect(isValidFleet([{ ...f[0], cells: [0, 1, 2, 3] }, ...f.slice(1)])).toBe(false); // wrong length
    expect(isValidFleet([{ ...f[0], cells: [7, 8, 9, 10, 11] }, ...f.slice(1)])).toBe(false); // wraps a row
    expect(isValidFleet([{ ...f[0], cells: [0, 2, 4, 6, 8] }, ...f.slice(1)])).toBe(false); // gaps
    expect(isValidFleet([{ ...f[0], cells: [20, 21, 22, 23, 24] }, ...f.slice(1)])).toBe(false); // overlaps the Battleship
    expect(isValidFleet([{ ...f[0], cells: [90, 100, 110, 120, 130] }, ...f.slice(1)])).toBe(false); // off the grid
    expect(isValidFleet("nope")).toBe(false);
  });

  it("random fleets are always legal", () => {
    for (let i = 0; i < 200; i++) expect(isValidFleet(randomFleet())).toBe(true);
  });

  it("marks hits and misses, sinks ships and alternates turns", () => {
    let s = battle();
    s = E.applyMove(s, { type: "fire", cell: 99 }, "a");
    expect(s.marks[1][99]).toBe("miss");
    expect(s.lastShot).toMatchObject({ by: 0, mark: "miss", sank: null });
    expect(E.currentPlayer(s)).toBe("b");
    s = E.applyMove(s, { type: "fire", cell: 80 }, "b"); // Ana's Destroyer, first square
    expect(s.marks[0][80]).toBe("hit");
    s = E.applyMove(s, { type: "fire", cell: 98 }, "a");
    s = E.applyMove(s, { type: "fire", cell: 81 }, "b");
    expect(s.lastShot).toMatchObject({ by: 1, mark: "hit", sank: "Destroyer" });
    expect(s.sunk[0]).toEqual(["Destroyer"]);
  });

  it("refuses repeat shots, off-grid shots and odd moves", () => {
    let s = battle();
    s = E.applyMove(s, { type: "fire", cell: 5 }, "a");
    s = E.applyMove(s, { type: "fire", cell: 5 }, "b");
    expect(E.isValidMove(s, { type: "fire", cell: 5 }, "a")).toBe(false);
    expect(E.isValidMove(s, { type: "fire", cell: CELLS }, "a")).toBe(false);
    expect(E.isValidMove(s, { type: "fire", cell: 1.5 }, "a")).toBe(false);
    expect(E.isValidMove(s, { type: "place", ships: rowsFleet() }, "a")).toBe(false);
    expect(E.isValidMove(s, null as never, "a")).toBe(false);
    expect(E.isValidMove(s, { type: "fire", cell: 6 }, "x")).toBe(false);
  });

  it("sinking the whole fleet wins", () => {
    let s = battle();
    const targets = rowsFleet().flatMap((sh) => sh.cells);
    let spare = 99;
    for (const cell of targets) {
      s = E.applyMove(s, { type: "fire", cell }, "a");
      if (s.phase === "over") break;
      s = E.applyMove(s, { type: "fire", cell: spare-- }, "b");
    }
    expect(E.getResult(s)).toEqual({ status: "win", winners: ["a"] });
    expect(E.currentPlayer(s)).toBeNull();
    expect(s.sunk[1]).toHaveLength(5);
  });

  it("hides the rival's unsunk ships, and reveals all at the end", () => {
    let s = battle();
    s = E.applyMove(s, { type: "fire", cell: 80 }, "a");
    s = E.applyMove(s, { type: "fire", cell: 50 }, "b");
    s = E.applyMove(s, { type: "fire", cell: 81 }, "a"); // sinks Ben's Destroyer
    const ana = E.viewFor(s, "a");
    expect(ana.fleets[0]).toHaveLength(5);
    expect(ana.fleets[1]!.map((x) => x.name)).toEqual(["Destroyer"]);
    expect(ana.marks).toEqual(s.marks);
    const watcher = E.viewFor(s, null);
    expect(watcher.fleets[0]).toEqual([]);
    expect(JSON.stringify(E.viewFor(E.setup(players), "a").fleets)).toBe("[null,null]");
  });

  it("never mutates the old state", () => {
    const s = battle();
    const before = JSON.stringify(s);
    E.applyMove(s, { type: "fire", cell: 0 }, "a");
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe("Sea Battle bot", () => {
  function play(levels: [string, string]) {
    let s: SeaBattleState = E.setup(players);
    for (let i = 0; i < 400 && s.phase !== "over"; i++) {
      const id = E.currentPlayer(s)!;
      const lvl = (id === "a" ? levels[0] : levels[1]) as "easy" | "medium" | "hard";
      const move = seaBattleBot(s, id, lvl);
      expect(E.isValidMove(s, move, id)).toBe(true);
      s = E.applyMove(s, move, id);
    }
    expect(s.phase).toBe("over");
    return s;
  }

  it("plays legal games to the end at every level", () => {
    play(["easy", "medium"]);
    play(["hard", "easy"]);
  });

  it("hard sinks a fleet in far fewer shots than easy", () => {
    const shots = (level: "easy" | "hard") => {
      let total = 0;
      for (let g = 0; g < 6; g++) {
        let s: SeaBattleState = E.setup(players);
        s = E.applyMove(s, { type: "place", ships: randomFleet() }, "a");
        s = E.applyMove(s, { type: "place", ships: randomFleet() }, "b");
        let n = 0;
        // Only Ana shoots: hand the turn straight back to her.
        while (s.phase !== "over") {
          s = { ...E.applyMove(s, seaBattleBot(s, "a", level), "a"), turn: 0 };
          n++;
        }
        total += n;
      }
      return total / 6;
    };
    const easy = shots("easy");
    const hard = shots("hard");
    expect(hard).toBeLessThan(easy * 0.75);
  });
});

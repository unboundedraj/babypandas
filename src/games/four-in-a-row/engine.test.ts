import { describe, expect, it } from "vitest";
import type { Player } from "../types";
import { bestColumns, fourInARowBot } from "./bot";
import { COLS, ROWS, dropRow, fourInARowEngine as engine, indexOf, winningCells, type FourInARowState } from "./engine";

const players: Player[] = [
  { id: "a", name: "Ana", color: "player-1" },
  { id: "b", name: "Ben", color: "player-2" },
];

function play(cols: number[], state = engine.setup(players)): FourInARowState {
  return cols.reduce((s, c) => engine.applyMove(s, c, engine.currentPlayer(s)!), state);
}

/** Seeded random numbers for repeatable bot games. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe("setup, dropping and turn order", () => {
  it("starts empty, 7×6, seat 0 to move", () => {
    const s = engine.setup(players);
    expect(s.board).toHaveLength(COLS * ROWS);
    expect(engine.currentPlayer(s)).toBe("a");
  });

  it("drops discs to the lowest free row and stacks them", () => {
    const s = play([3, 3]);
    expect(s.board[indexOf(ROWS - 1, 3)]).toBe(0);
    expect(s.board[indexOf(ROWS - 2, 3)]).toBe(1);
    expect(s.lastCell).toBe(indexOf(ROWS - 2, 3));
    expect(dropRow(s.board, 3)).toBe(ROWS - 3);
  });

  it("alternates turns and honours firstSeat", () => {
    expect(engine.currentPlayer(play([0]))).toBe("b");
    expect(engine.currentPlayer(engine.setup(players, { firstSeat: 1 }))).toBe("b");
  });

  it("needs exactly two players", () => {
    expect(() => engine.setup(players.slice(0, 1))).toThrow();
  });
});

describe("wins and draws", () => {
  it("detects a horizontal win", () => {
    const s = play([0, 0, 1, 1, 2, 2, 3]);
    expect(engine.getResult(s)).toEqual({ status: "win", winners: ["a"] });
    expect(winningCells(s.board)?.cells).toEqual([38, 39, 40, 41].map((i) => i - 3));
  });

  it("detects a vertical win", () => {
    expect(engine.getResult(play([4, 5, 4, 5, 4, 5, 4]))).toEqual({ status: "win", winners: ["a"] });
  });

  it("detects both diagonals", () => {
    // rising: a at (5,0),(4,1),(3,2),(2,3)
    const rising = play([0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]);
    expect(engine.getResult(rising)).toEqual({ status: "win", winners: ["a"] });
    // falling: mirror image
    const falling = play([6, 5, 5, 4, 4, 3, 4, 3, 3, 0, 3]);
    expect(engine.getResult(falling)).toEqual({ status: "win", winners: ["a"] });
  });

  it("lets the second player win", () => {
    expect(engine.getResult(play([0, 1, 0, 1, 0, 1, 6, 1]))).toEqual({ status: "win", winners: ["b"] });
  });

  it("detects a draw on a full board with no line", () => {
    // Columns filled in pairs so colours alternate every two rows: no four in any direction.
    const order = [0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 2, 3, 2, 3, 2, 3, 3, 2, 3, 2, 3, 2, 4, 5, 4, 5, 4, 5, 5, 4, 5, 4, 5, 4, 6, 6, 6, 6, 6, 6];
    const s = play(order);
    expect(engine.getResult(s)).toEqual({ status: "draw" });
    expect(winningCells(s.board)).toBeNull();
  });
});

describe("invalid moves", () => {
  it("rejects full columns, out-of-range columns and non-integers", () => {
    const full = play([2, 2, 2, 2, 2, 2]);
    expect(engine.isValidMove(full, 2, "a")).toBe(false);
    expect(engine.isValidMove(full, 7, "a")).toBe(false);
    expect(engine.isValidMove(full, -1, "a")).toBe(false);
    expect(engine.isValidMove(full, 1.5, "a")).toBe(false);
    expect(engine.getValidMoves!(full, "a")).toEqual([0, 1, 3, 4, 5, 6]);
  });

  it("rejects moves out of turn, by strangers, and after the game ends", () => {
    const s = play([0]);
    expect(engine.isValidMove(s, 1, "a")).toBe(false);
    expect(engine.isValidMove(s, 1, "zed")).toBe(false);
    const won = play([0, 0, 1, 1, 2, 2, 3]);
    expect(engine.isValidMove(won, 4, "b")).toBe(false);
    expect(() => engine.applyMove(won, 4, "b")).toThrow();
  });

  it("never changes the old state", () => {
    const s = play([3]);
    const before = JSON.stringify(s);
    engine.applyMove(s, 4, "b");
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe("bot", () => {
  it("takes a winning move at every level above easy", () => {
    const s = play([0, 6, 1, 6, 2, 5]); // a has 0,1,2 on the bottom row
    for (const level of ["medium", "hard"] as const) expect(fourInARowBot(s, "a", level)).toBe(3);
  });

  it("hard blocks an immediate threat", () => {
    const s = play([0, 6, 1, 6, 2]); // b to move, a threatens column 3
    expect(fourInARowBot(s, "b", "hard")).toBe(3);
    expect(bestColumns(s, 5)).toEqual([3]);
  });

  it("only plays valid moves at every level", () => {
    for (const level of ["easy", "medium", "hard"] as const) {
      let s = engine.setup(players);
      const random = seeded(3);
      while (engine.getResult(s).status === "playing") {
        const by = engine.currentPlayer(s)!;
        const move = fourInARowBot(s, by, level, random);
        expect(engine.isValidMove(s, move, by)).toBe(true);
        s = engine.applyMove(s, move, by);
      }
    }
  }, 180_000);

  it("hard beats easy", () => {
    let hardWins = 0;
    for (let g = 0; g < 6; g++) {
      const random = seeded(100 + g);
      let s = engine.setup(players, { firstSeat: (g % 2) as 0 | 1 });
      while (engine.getResult(s).status === "playing") {
        const by = engine.currentPlayer(s)!;
        s = engine.applyMove(s, fourInARowBot(s, by, by === "a" ? "hard" : "easy", random), by);
      }
      const r = engine.getResult(s);
      if (r.status === "win" && r.winners[0] === "a") hardWins++;
    }
    expect(hardWins).toBe(6);
  }, 180_000);

  it("hard answers quickly enough to feel instant", () => {
    const start = performance.now();
    fourInARowBot(play([3, 3, 2]), "b", "hard");
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

import { describe, expect, it } from "vitest";
import type { Player } from "../types";
import { bestMoves, ticTacToeBot } from "./bot";
import { markOf, ticTacToeEngine as engine, winningLine, type TicTacToeState } from "./engine";

const players: Player[] = [
  { id: "a", name: "Ana", color: "player-1" },
  { id: "b", name: "Ben", color: "player-2" },
];

/** Play moves alternately starting from whoever's turn it is. */
function play(moves: number[], state = engine.setup(players)): TicTacToeState {
  return moves.reduce((s, m) => engine.applyMove(s, m, engine.currentPlayer(s)!), state);
}

describe("setup and turn order", () => {
  it("starts empty with seat 0 to move", () => {
    const s = engine.setup(players);
    expect(s.board.every((c) => c === null)).toBe(true);
    expect(engine.currentPlayer(s)).toBe("a");
    expect(engine.getResult(s)).toEqual({ status: "playing" });
  });

  it("can start with seat 1, who then plays X", () => {
    const s = engine.setup(players, { firstSeat: 1 });
    expect(engine.currentPlayer(s)).toBe("b");
    expect(markOf(s, 1)).toBe("X");
    expect(markOf(s, 0)).toBe("O");
  });

  it("alternates turns", () => {
    const s = play([4]);
    expect(engine.currentPlayer(s)).toBe("b");
    expect(engine.currentPlayer(play([4, 0]))).toBe("a");
  });

  it("needs exactly two players", () => {
    expect(() => engine.setup(players.slice(0, 1))).toThrow();
  });
});

describe("wins and draws", () => {
  it.each([
    ["top row", [0, 3, 1, 4, 2]],
    ["middle row", [3, 0, 4, 1, 5]],
    ["left column", [0, 1, 3, 2, 6]],
    ["right column", [2, 0, 5, 1, 8]],
    ["diagonal", [0, 1, 4, 2, 8]],
    ["anti-diagonal", [2, 0, 4, 1, 6]],
  ])("detects a win on the %s", (_, moves) => {
    const s = play(moves);
    expect(engine.getResult(s)).toEqual({ status: "win", winners: ["a"] });
    expect(engine.currentPlayer(s)).toBeNull();
    expect(winningLine(s.board)?.seat).toBe(0);
  });

  it("lets the second player win", () => {
    expect(engine.getResult(play([0, 3, 1, 4, 8, 5]))).toEqual({ status: "win", winners: ["b"] });
  });

  it("detects a draw on a full board with no line", () => {
    // X O X / X O O / O X X
    const s = play([0, 1, 2, 4, 3, 5, 7, 6, 8]);
    expect(engine.getResult(s)).toEqual({ status: "draw" });
    expect(engine.getValidMoves!(s, "a")).toEqual([]);
  });

  it("counts a win made on the last cell as a win, not a draw", () => {
    // Final board X O X / O X O / O X X: X completes the 0-4-8 diagonal with the 9th move.
    const before = play([0, 1, 2, 3, 4, 5, 7, 6]);
    expect(engine.getResult(before).status).toBe("playing");
    expect(engine.getResult(play([8], before))).toEqual({ status: "win", winners: ["a"] });
  });
});

describe("invalid moves", () => {
  const s = play([4]);
  it("rejects occupied cells, out-of-range cells and non-integers", () => {
    expect(engine.isValidMove(s, 4, "b")).toBe(false);
    expect(engine.isValidMove(s, 9, "b")).toBe(false);
    expect(engine.isValidMove(s, -1, "b")).toBe(false);
    expect(engine.isValidMove(s, 1.5, "b")).toBe(false);
  });
  it("rejects a move out of turn or by a stranger", () => {
    expect(engine.isValidMove(s, 0, "a")).toBe(false);
    expect(engine.isValidMove(s, 0, "zed")).toBe(false);
  });
  it("rejects moves after the game ends", () => {
    const won = play([0, 3, 1, 4, 2]);
    expect(engine.isValidMove(won, 8, "b")).toBe(false);
  });
  it("throws when applying an invalid move", () => {
    expect(() => engine.applyMove(s, 4, "b")).toThrow();
  });
  it("never changes the old state", () => {
    const before = JSON.stringify(s);
    engine.applyMove(s, 0, "b");
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe("bot", () => {
  const seq = (values: number[]) => {
    let i = 0;
    return () => values[i++ % values.length];
  };

  it("takes a winning move", () => {
    // X: 0, 1 ; O: 3, 4 ; X to move → 2 wins
    const s = play([0, 3, 1, 4]);
    expect(bestMoves(s)).toEqual([2]);
    expect(ticTacToeBot(s, "a", "hard")).toBe(2);
  });

  it("blocks the opponent's line", () => {
    // X: 0, 1 ; O: 4 ; O to move must block 2
    const s = play([0, 4, 1]);
    expect(ticTacToeBot(s, "b", "hard")).toBe(2);
  });

  it("only plays valid moves at every level", () => {
    for (const level of ["easy", "medium", "hard"] as const) {
      let s = engine.setup(players);
      while (engine.getResult(s).status === "playing") {
        const by = engine.currentPlayer(s)!;
        const move = ticTacToeBot(s, by, level);
        expect(engine.isValidMove(s, move, by)).toBe(true);
        s = engine.applyMove(s, move, by);
      }
    }
  });

  it("medium uses the best move or a random one depending on the coin", () => {
    const s = play([0, 3, 1, 4]); // X to move, 2 wins
    expect(ticTacToeBot(s, "a", "medium", seq([0.1, 0]))).toBe(2); // coin < .5 → best
    expect(ticTacToeBot(s, "a", "medium", seq([0.9, 0]))).toBe(2); // random pick index 0 of [2,5,6,7,8]
    expect(ticTacToeBot(s, "a", "medium", seq([0.9, 0.99]))).toBe(8);
  });

  it("hard never loses, whoever starts, against every possible opponent", () => {
    let games = 0;
    function explore(s: TicTacToeState, botSeat: 0 | 1, random: () => number) {
      const result = engine.getResult(s);
      if (result.status !== "playing") {
        games++;
        if (result.status === "win") expect(result.winners).toEqual([s.players[botSeat]]);
        return;
      }
      const by = engine.currentPlayer(s)!;
      if (by === s.players[botSeat]) explore(engine.applyMove(s, ticTacToeBot(s, by, "hard", random), by), botSeat, random);
      else for (const m of engine.getValidMoves!(s, by)) explore(engine.applyMove(s, m, by), botSeat, random);
    }
    for (const random of [() => 0, () => 0.5, () => 0.999]) {
      explore(engine.setup(players, { firstSeat: 0 }), 0, random);
      explore(engine.setup(players, { firstSeat: 0 }), 1, random);
    }
    expect(games).toBeGreaterThan(100);
  });
});

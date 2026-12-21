import { describe, expect, it } from "vitest";
import type { Player } from "../types";
import { checkersBot } from "./bot";
import {
  DRAW_PLIES,
  at,
  checkersEngine as engine,
  countPieces,
  isDark,
  legalMoves,
  mustCapture,
  toGrid,
  type CheckersState,
  type Piece,
} from "./engine";

const players: Player[] = [
  { id: "ana", name: "Ana", color: "player-1" },
  { id: "ben", name: "Ben", color: "player-2" },
];
const fresh = () => engine.setup(players);
let nextId = 100;
/** A board with only the pieces given: [row, col, seat, king?]. */
function board(
  pieces: [number, number, 0 | 1, boolean?][],
  turn: 0 | 1 = 0,
): CheckersState {
  const b: (Piece | null)[] = Array(64).fill(null);
  for (const [r, c, seat, king] of pieces)
    b[at(r, c)] = { id: nextId++, seat, king: Boolean(king) };
  return { ...fresh(), board: b, turn };
}
const play = (s: CheckersState, path: number[]) =>
  engine.applyMove(s, { path }, s.players[s.turn]);

describe("set-up", () => {
  it("12 pieces each on the dark squares; seat 0 at the bottom moves first", () => {
    const s = fresh();
    expect(countPieces(s, 0).pieces).toBe(12);
    expect(countPieces(s, 1).pieces).toBe(12);
    s.board.forEach((p, i) => p && expect(isDark(i)).toBe(true));
    expect(s.board[at(5, 0)]?.seat).toBe(0);
    expect(s.board[at(2, 1)]?.seat).toBe(1);
    expect(engine.currentPlayer(s)).toBe("ana");
    expect(engine.getValidMoves!(s, "ana").length).toBe(7);
  });

  it("the rematch can start with the other seat", () => {
    expect(engine.currentPlayer(engine.setup(players, { firstSeat: 1 }))).toBe(
      "ben",
    );
  });
});

describe("moving", () => {
  it("men move one square diagonally forward, and turns alternate", () => {
    const s = play(fresh(), [at(5, 0), at(4, 1)]);
    expect(s.board[at(4, 1)]?.seat).toBe(0);
    expect(engine.currentPlayer(s)).toBe("ben");
    expect(engine.isValidMove(s, { path: [at(2, 1), at(3, 2)] }, "ana")).toBe(
      false,
    );
  });

  it("men can't move backward or sideways; kings can move backward", () => {
    const s = board([
      [4, 3, 0],
      [0, 1, 1],
      [6, 3, 0, true],
    ]);
    expect(engine.isValidMove(s, { path: [at(4, 3), at(5, 4)] }, "ana")).toBe(
      false,
    );
    expect(engine.isValidMove(s, { path: [at(4, 3), at(4, 5)] }, "ana")).toBe(
      false,
    );
    expect(engine.isValidMove(s, { path: [at(6, 3), at(7, 4)] }, "ana")).toBe(
      true,
    );
  });

  it("rejects junk and moves out of turn", () => {
    const s = fresh();
    expect(engine.isValidMove(s, { path: [] }, "ana")).toBe(false);
    expect(engine.isValidMove(s, { path: [at(5, 0), 99] }, "ana")).toBe(false);
    expect(engine.isValidMove(s, { path: [at(2, 1), at(3, 0)] }, "ben")).toBe(
      false,
    );
    expect(() => play(s, [at(5, 0), at(3, 2)])).toThrow();
  });

  it("never changes the old state", () => {
    const s = fresh();
    const before = JSON.stringify(s);
    play(s, [at(5, 0), at(4, 1)]);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe("captures", () => {
  it("a jump removes the piece jumped over", () => {
    const s = board([
      [5, 2, 0],
      [4, 3, 1],
      [0, 7, 1],
    ]);
    const n = play(s, [at(5, 2), at(3, 4)]);
    expect(n.board[at(4, 3)]).toBeNull();
    expect(n.last?.captured).toEqual([at(4, 3)]);
    expect(countPieces(n, 1).pieces).toBe(1);
  });

  it("captures are compulsory", () => {
    const s = board([
      [5, 2, 0],
      [4, 3, 1],
      [6, 7, 0],
      [0, 7, 1],
    ]);
    expect(mustCapture(s)).toBe(true);
    expect(engine.isValidMove(s, { path: [at(6, 7), at(5, 6)] }, "ana")).toBe(
      false,
    );
    expect(
      legalMoves(toGrid(s.board), 0).every((m) => m.captured.length > 0),
    ).toBe(true);
  });

  it("a multi-jump must continue to the end", () => {
    const s = board([
      [7, 0, 0],
      [6, 1, 1],
      [4, 3, 1],
      [0, 7, 1],
    ]);
    expect(engine.isValidMove(s, { path: [at(7, 0), at(5, 2)] }, "ana")).toBe(
      false,
    );
    const n = play(s, [at(7, 0), at(5, 2), at(3, 4)]);
    expect(n.last?.captured.length).toBe(2);
    expect(countPieces(n, 1).pieces).toBe(1);
  });

  it("a man that reaches the far row by jumping is crowned and stops", () => {
    // After landing on row 0 a king could jump on, but a newly crowned man's move ends.
    const s = board([
      [2, 1, 0],
      [1, 2, 1],
      [1, 4, 1],
      [5, 5, 1],
    ]);
    const moves = legalMoves(toGrid(s.board), 0);
    expect(moves.map((m) => m.path)).toEqual([[at(2, 1), at(0, 3)]]);
    const n = play(s, [at(2, 1), at(0, 3)]);
    expect(n.board[at(0, 3)]?.king).toBe(true);
    expect(n.last?.crowned).toBe(true);
    expect(engine.currentPlayer(n)).toBe("ben");
  });

  it("kings capture backward too", () => {
    const s = board([
      [3, 4, 0, true],
      [4, 5, 1],
      [0, 1, 1],
    ]);
    const n = play(s, [at(3, 4), at(5, 6)]);
    expect(n.board[at(4, 5)]).toBeNull();
  });
});

describe("crowning and endings", () => {
  it("a man reaching the far row becomes a king", () => {
    const s = board([
      [1, 2, 0],
      [6, 1, 1],
    ]);
    const n = play(s, [at(1, 2), at(0, 1)]);
    expect(n.board[at(0, 1)]?.king).toBe(true);
  });

  it("a player with no pieces left loses", () => {
    const s = board([
      [5, 2, 0],
      [4, 3, 1],
    ]);
    const n = play(s, [at(5, 2), at(3, 4)]);
    expect(engine.getResult(n)).toEqual({ status: "win", winners: ["ana"] });
    expect(engine.currentPlayer(n)).toBeNull();
  });

  it("a player who can't move loses", () => {
    // Ben's man at the bottom edge can't move forward.
    const s = board(
      [
        [7, 0, 1],
        [0, 7, 0],
      ],
      1,
    );
    expect(engine.getResult(s)).toEqual({ status: "win", winners: ["ana"] });
  });

  it("40 moves each with only kings moving and no captures is a draw", () => {
    const s = {
      ...board([
        [0, 1, 0, true],
        [7, 6, 1, true],
      ]),
      quiet: DRAW_PLIES - 1,
    };
    const n = play(s, [at(0, 1), at(1, 2)]);
    expect(engine.getResult(n)).toEqual({ status: "draw" });
  });

  it("a man moving resets the draw count", () => {
    const s = {
      ...board([
        [5, 0, 0],
        [0, 1, 1],
      ]),
      quiet: 50,
    };
    expect(play(s, [at(5, 0), at(4, 1)]).quiet).toBe(0);
  });
});

describe("bot", () => {
  const seeded = (seed: number) => () =>
    (seed = (seed * 16807) % 2147483647) / 2147483647;

  it("every level plays legal moves", () => {
    for (const level of ["easy", "medium", "hard"] as const) {
      const s = fresh();
      const m = checkersBot(s, "ana", level, seeded(3));
      expect(engine.isValidMove(s, m, "ana")).toBe(true);
    }
  }, 180_000);

  it("takes a free piece", () => {
    const s = board([
      [5, 2, 0],
      [4, 3, 1],
      [0, 1, 1],
      [0, 5, 1],
    ]);
    expect(checkersBot(s, "ana", "hard").path).toEqual([at(5, 2), at(3, 4)]);
  });

  it("hard beats easy", () => {
    let wins = 0;
    for (let g = 0; g < 4; g++) {
      let s = engine.setup(players, { firstSeat: (g % 2) as 0 | 1 });
      const rnd = seeded(10 + g);
      for (
        let ply = 0;
        ply < 300 && engine.getResult(s).status === "playing";
        ply++
      ) {
        const me = s.players[s.turn];
        s = engine.applyMove(
          s,
          checkersBot(s, me, me === "ana" ? "hard" : "easy", rnd),
          me,
        );
      }
      const r = engine.getResult(s);
      if (r.status === "win" && r.winners[0] === "ana") wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(3);
  }, 180_000);

  it("hard answers quickly", () => {
    const s = fresh();
    const t = performance.now();
    checkersBot(s, "ana", "hard");
    expect(performance.now() - t).toBeLessThan(1500);
  });
});

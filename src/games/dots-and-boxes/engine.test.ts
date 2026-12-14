import { describe, expect, it } from "vitest";
import type { Player } from "../types";
import { boxesGivenAway, capturingLines, dotsAndBoxesBot, safeLines } from "./bot";
import { boxSides, dotsAndBoxesEngine as engine, hLine, lineAt, lineCount, scores, vLine, type DotsAndBoxesState } from "./engine";

const mk = (n: number): Player[] => ["a", "b", "c", "d"].slice(0, n).map((id, i) => ({ id, name: id, color: `player-${i + 1}` }));
const two = mk(2);

/** Draw lines in order; each is played by whoever's turn it is. */
function play(lines: number[], state = engine.setup(two)): DotsAndBoxesState {
  return lines.reduce((s, l) => engine.applyMove(s, l, engine.currentPlayer(s)!), state);
}

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe("setup and geometry", () => {
  it("uses a 4×4 grid for two players and 5×5 for three or four", () => {
    const s2 = engine.setup(two);
    expect([s2.rows, s2.cols, s2.lines.length, s2.boxes.length]).toEqual([4, 4, 40, 16]);
    const s4 = engine.setup(mk(4));
    expect([s4.rows, s4.lines.length, s4.boxes.length]).toEqual([5, 60, 25]);
  });

  it("numbers lines horizontally first, then vertically", () => {
    const s = engine.setup(two);
    expect(lineAt(s, hLine(s, 2, 3))).toEqual({ o: "h", r: 2, c: 3 });
    expect(lineAt(s, vLine(s, 1, 4))).toEqual({ o: "v", r: 1, c: 4 });
    expect(lineCount(s)).toBe(40);
  });

  it("needs 2 to 4 players and honours firstSeat", () => {
    expect(() => engine.setup(mk(1))).toThrow();
    expect(engine.currentPlayer(engine.setup(mk(3), { firstSeat: 2 }))).toBe("c");
  });
});

describe("turns and boxes", () => {
  const s0 = engine.setup(two);
  const [top, bottom, left, right] = boxSides(s0, 0, 0);

  it("passes the turn when no box is closed", () => {
    expect(engine.currentPlayer(play([top]))).toBe("b");
    expect(engine.currentPlayer(play([top, bottom]))).toBe("a");
  });

  it("scores a closed box and gives the same player another turn", () => {
    // a: top, b: bottom, a: left, b: right → b closes box 0
    const s = play([top, bottom, left, right]);
    expect(s.boxes[0]).toBe(1);
    expect(s.lastClosed).toBe(1);
    expect(engine.currentPlayer(s)).toBe("b");
    expect(scores(s)).toEqual([0, 1]);
  });

  it("closes two boxes with one line", () => {
    const st = engine.setup(two);
    const [t0, b0, l0] = boxSides(st, 0, 0);
    const [t1, b1, , r1] = boxSides(st, 0, 1);
    const shared = vLine(st, 0, 1);
    // six sides drawn by alternating players, then the shared line closes both boxes
    const s = play([t0, b0, l0, t1, b1, r1, shared], st);
    expect(s.lastClosed).toBe(2);
    expect(s.boxes[0]).toBe(s.boxes[1]);
    expect(scores(s)[s.boxes[0]!]).toBe(2);
  });

  it("rotates through three players", () => {
    const st = engine.setup(mk(3));
    const s = play([0, 1, 2], st);
    expect(engine.currentPlayer(s)).toBe("a");
  });
});

describe("end of game", () => {
  it("ends when every line is drawn; most boxes wins", () => {
    let s = engine.setup(two);
    while (engine.getResult(s).status === "playing") s = engine.applyMove(s, engine.getValidMoves!(s, engine.currentPlayer(s)!)[0], engine.currentPlayer(s)!);
    const r = engine.getResult(s);
    const sc = scores(s);
    expect(sc[0] + sc[1]).toBe(16);
    if (sc[0] === sc[1]) expect(r).toEqual({ status: "draw" });
    else expect(r).toEqual({ status: "win", winners: [sc[0] > sc[1] ? "a" : "b"] });
  });

  it("shares the win between leaders and calls an all-way tie a draw", () => {
    const st = engine.setup(mk(3));
    const full = { ...st, lines: st.lines.map(() => 0) };
    const shared = { ...full, boxes: full.boxes.map((_, i) => (i < 10 ? 0 : i < 20 ? 1 : 2)) };
    expect(engine.getResult(shared)).toEqual({ status: "win", winners: ["a", "b"] });
    const two4 = engine.setup(two);
    const tie = { ...two4, lines: two4.lines.map(() => 0), boxes: two4.boxes.map((_, i) => i % 2) };
    expect(engine.getResult(tie)).toEqual({ status: "draw" });
  });
});

describe("invalid moves", () => {
  it("rejects drawn lines, out-of-range lines, non-integers, wrong player", () => {
    const s = play([0]);
    expect(engine.isValidMove(s, 0, "b")).toBe(false);
    expect(engine.isValidMove(s, 40, "b")).toBe(false);
    expect(engine.isValidMove(s, -1, "b")).toBe(false);
    expect(engine.isValidMove(s, 1.5, "b")).toBe(false);
    expect(engine.isValidMove(s, 1, "a")).toBe(false);
    expect(() => engine.applyMove(s, 0, "b")).toThrow();
  });

  it("never changes the old state", () => {
    const s = play([0, 5]);
    const before = JSON.stringify(s);
    engine.applyMove(s, 9, engine.currentPlayer(s)!);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe("bot", () => {
  const st = engine.setup(two);
  const [top, bottom, left, right] = boxSides(st, 0, 0);

  it("medium and hard take a box when one is ready", () => {
    const s = play([top, bottom, left]); // b to move, box 0 has three sides
    expect(capturingLines(s)).toEqual([right]);
    for (const level of ["medium", "hard"] as const) expect(dotsAndBoxesBot(s, "b", level)).toBe(right);
  });

  it("medium and hard never draw a third side while a safe line exists", () => {
    const s = play([top, bottom]); // box 0 has two sides
    const safe = safeLines(s);
    expect(safe).not.toContain(left);
    expect(safe).not.toContain(right);
    for (let k = 0; k < 20; k++) expect(safe).toContain(dotsAndBoxesBot(s, "a", "medium", seeded(k)));
  });

  it("hard gives away the fewest boxes when it must", () => {
    // Every box gets two parallel sides (the vertical ones), so any horizontal line gives something away.
    let s = engine.setup(two);
    for (let r = 0; r < 4; r++) for (let c = 0; c <= 4; c++) if (s.lines[vLine(s, r, c)] === null) s = engine.applyMove(s, vLine(s, r, c), engine.currentPlayer(s)!);
    expect(safeLines(s)).toEqual([]);
    const move = dotsAndBoxesBot(s, engine.currentPlayer(s)!, "hard");
    const fewest = Math.min(...engine.getValidMoves!(s, engine.currentPlayer(s)!).map((m) => boxesGivenAway(s, m)));
    expect(boxesGivenAway(s, move)).toBe(fewest);
  });

  it("only plays valid moves at every level, and hard beats easy", () => {
    let hardWins = 0;
    for (let g = 0; g < 8; g++) {
      const random = seeded(50 + g);
      let s = engine.setup(two, { firstSeat: g % 2 });
      while (engine.getResult(s).status === "playing") {
        const by = engine.currentPlayer(s)!;
        const move = dotsAndBoxesBot(s, by, by === "a" ? "hard" : "easy", random);
        expect(engine.isValidMove(s, move, by)).toBe(true);
        s = engine.applyMove(s, move, by);
      }
      const r = engine.getResult(s);
      if (r.status === "win" && r.winners.includes("a")) hardWins++;
    }
    expect(hardWins).toBeGreaterThanOrEqual(7);
  });
});

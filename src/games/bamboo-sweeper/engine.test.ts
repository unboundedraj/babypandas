import { describe, expect, it } from "vitest";
import { LEVELS, LEVEL_SIZE, chord, dig, neighbours, newBoard, pitsLeft, toggleFlag, type Board } from "./engine";

/** A board with pits placed by digging a corner of a fresh one. */
function started(level: "easy" | "medium" | "hard" = "easy", seed = 7): Board {
  return dig(newBoard(level, seed), 0).board;
}

describe("Bamboo Sweeper", () => {
  it("has the three sizes, with Hard turned upright for phones", () => {
    for (const l of LEVELS) {
      const b = newBoard(l, 1);
      expect(b.w * b.h).toBe(LEVEL_SIZE[l].w * LEVEL_SIZE[l].h);
      expect(b.status).toBe("ready");
    }
    const tall = newBoard("hard", 1, true);
    expect([tall.w, tall.h]).toEqual([16, 30]);
    expect([newBoard("easy", 1, true).w, newBoard("easy", 1, true).h]).toEqual([9, 9]);
  });

  it("never puts a pit on or next to the first dig, which opens an area", () => {
    for (let seed = 1; seed < 60; seed++) {
      for (const l of LEVELS) {
        const fresh = newBoard(l, seed);
        const at = Math.floor((fresh.w * fresh.h) / 2) + 3;
        const { board, opened } = dig(fresh, at);
        expect(board.status).not.toBe("lost");
        expect(board.pit.filter(Boolean).length).toBe(LEVEL_SIZE[l].pits);
        expect(board.pit[at]).toBe(false);
        for (const n of neighbours(board, at)) expect(board.pit[n]).toBe(false);
        expect(board.near[at]).toBe(0);
        expect(opened.length).toBeGreaterThan(1);
        expect(opened[0]).toBe(at);
      }
    }
  });

  it("counts the pits around every tile", () => {
    const b = started("medium", 3);
    for (let i = 0; i < b.w * b.h; i++) expect(b.near[i]).toBe(neighbours(b, i).filter((j) => b.pit[j]).length);
  });

  it("is the same board for the same seed and first dig", () => {
    expect(started("hard", 42).pit).toEqual(started("hard", 42).pit);
    expect(started("hard", 42).pit).not.toEqual(started("hard", 43).pit);
  });

  it("never changes the old board", () => {
    const a = newBoard("easy", 5);
    const b = dig(a, 40).board;
    expect(a.cover.every((c) => c === "hidden")).toBe(true);
    expect(a.pit).toEqual([]);
    const c = toggleFlag(b, b.cover.indexOf("hidden"));
    expect(b.cover.includes("flag")).toBe(false);
    expect(c.cover.includes("flag")).toBe(true);
  });

  it("loses when digging a pit and ignores moves afterwards", () => {
    const b = started();
    const pit = b.pit.indexOf(true);
    const { board } = dig(b, pit);
    expect(board.status).toBe("lost");
    expect(board.boom).toBe(pit);
    const safe = board.pit.findIndex((p, i) => !p && board.cover[i] === "hidden");
    expect(dig(board, safe).board).toBe(board);
    expect(toggleFlag(board, safe)).toBe(board);
  });

  it("wins when every safe tile is open, flagging the pits", () => {
    let b = started("easy", 11);
    for (let i = 0; i < b.w * b.h; i++) if (!b.pit[i]) b = dig(b, i).board;
    expect(b.status).toBe("won");
    expect(b.opened).toBe(81 - 10);
    expect(b.pit.every((p, i) => !p || b.cover[i] === "flag")).toBe(true);
    expect(pitsLeft(b)).toBe(0);
  });

  it("flags only hidden tiles, and digging a flag does nothing", () => {
    const b = started();
    const open = b.cover.indexOf("open");
    expect(toggleFlag(b, open)).toBe(b);
    const hidden = b.cover.indexOf("hidden");
    const f = toggleFlag(b, hidden);
    expect(f.cover[hidden]).toBe("flag");
    expect(dig(f, hidden).board).toBe(f);
    expect(toggleFlag(f, hidden).cover[hidden]).toBe("hidden");
    expect(pitsLeft(f)).toBe(9);
  });

  it("chords an open number when its flags match, and loses on a wrong flag", () => {
    let b = started("medium", 9);
    // Find an open number with a hidden neighbour.
    const i = b.cover.findIndex((c, k) => c === "open" && b.near[k] > 0 && neighbours(b, k).some((j) => b.cover[j] === "hidden" && !b.pit[j]));
    expect(i).toBeGreaterThanOrEqual(0);
    const around = neighbours(b, i);
    // Not enough flags: nothing happens.
    expect(chord(b, i).board).toBe(b);
    // Right flags: the other hidden neighbours open.
    let right = b;
    for (const j of around) if (b.pit[j]) right = toggleFlag(right, j);
    const ok = chord(right, i);
    expect(ok.board.status).not.toBe("lost");
    for (const j of around) if (!b.pit[j]) expect(ok.board.cover[j]).toBe("open");
    // Wrong flags (on safe tiles): it digs a pit.
    const safeHidden = around.filter((j) => !b.pit[j] && b.cover[j] === "hidden");
    if (safeHidden.length >= b.near[i]) {
      let wrong = b;
      for (const j of safeHidden.slice(0, b.near[i])) wrong = toggleFlag(wrong, j);
      expect(chord(wrong, i).board.status).toBe("lost");
    }
    b = ok.board;
    expect(b.moves).toBe(2);
  });
});

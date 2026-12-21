import { describe, expect, it } from "vitest";
import { parsePlaySetup, playHref } from "./setup";
import type { GameMeta } from "./types";

const ttt: GameMeta = {
  slug: "tic-tac-toe", name: "T", tagline: "", description: "", minPlayers: 2, maxPlayers: 2,
  modes: ["local", "bot"], category: "classic", avgDurationMin: 2,
};
const ludo: GameMeta = { ...ttt, slug: "ludo", maxPlayers: 4, modes: ["local"] };
const parse = (query: string, meta = ttt) => parsePlaySetup(new URLSearchParams(query), meta);

describe("parsePlaySetup", () => {
  it("keeps the chosen number of players when names are left blank", () => {
    expect(parse("mode=local&name=&name=&name=Cat&name=", ludo).players.map((p) => p.name)).toEqual(["Player 1", "Player 2", "Cat", "Player 4"]);
  });

  it("only allows the player counts and game types a game lists", () => {
    const carrom: GameMeta = { ...ludo, playerCounts: [2, 4], variants: [{ id: "board", name: "", description: "" }, { id: "points", name: "", description: "" }] };
    expect(parse("mode=local&name=A&name=B&name=C", carrom).players).toHaveLength(4);
    expect(parse("mode=local&name=A&name=B&variant=points", carrom)).toMatchObject({ variant: "points" });
    expect(parse("mode=local&variant=nope", carrom).variant).toBe("board");
    expect(parse("mode=local").variant).toBeUndefined();
  });

  it("reads a pass-and-play setup", () => {
    const s = parse("mode=local&name=Ana&name=Ben&color=player-2&color=player-1");
    expect(s.mode).toBe("local");
    expect(s.players.map((p) => [p.name, p.color, Boolean(p.isBot)])).toEqual([
      ["Ana", "player-2", false],
      ["Ben", "player-1", false],
    ]);
    expect(s.me).toBe(0);
  });

  it("reads a bot setup with a level", () => {
    const s = parse("mode=bot&name=Ana&level=hard");
    expect(s.level).toBe("hard");
    expect(s.players[1]).toMatchObject({ name: "Panda Bot", isBot: true });
  });

  it("falls back on bad values", () => {
    const s = parse("mode=space&name=&name=%20%20&color=red&color=red&level=god");
    expect(s.mode).toBe("local");
    expect(s.level).toBe("medium");
    expect(s.players.map((p) => p.name)).toEqual(["Player 1", "Player 2"]);
    expect(new Set(s.players.map((p) => p.color)).size).toBe(2);
  });

  it("ignores bot mode when the game has no bot", () => {
    expect(parse("mode=bot", ludo).mode).toBe("local");
  });

  it("keeps player count within the game's range and colours unique", () => {
    const s = parse("name=A&name=B&name=C&name=D&name=E&color=player-1&color=player-1", ludo);
    expect(s.players).toHaveLength(4);
    expect(new Set(s.players.map((p) => p.color)).size).toBe(4);
    expect(parse("name=A", ludo).players).toHaveLength(2);
  });

  it("round-trips through playHref", () => {
    const href = playHref("tic-tac-toe", { mode: "bot", names: ["Ana"], colors: ["player-3", "player-4"], level: "easy" });
    const s = parse(href.split("?")[1]);
    expect(s).toMatchObject({ mode: "bot", level: "easy" });
    expect(s.players.map((p) => p.color)).toEqual(["player-3", "player-4"]);
  });
});

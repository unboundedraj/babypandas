import { describe, expect, it } from "vitest";
import {
  MAX_NAME_LENGTH,
  MAX_RECENT_GAMES,
  MAX_SAVED_NAMES,
  createSettings,
  mergeNames,
  mergeRecentGames,
  type RecentGame,
} from "./settings";
import type { StorageLike } from "./storage";

function memoryStorage(initial: Record<string, string> = {}): StorageLike {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const game = (over: Partial<RecentGame> = {}): RecentGame => ({
  slug: "tic-tac-toe",
  mode: "local",
  players: ["Ana", "Ben"],
  playedAt: 1,
  ...over,
});

describe("mergeNames", () => {
  it("puts new names first, removes duplicates ignoring case, and trims", () => {
    expect(mergeNames(["Ana", "Ben"], ["  ben ", "Cy"])).toEqual(["ben", "Cy", "Ana"]);
  });

  it("drops empty names and caps length and count", () => {
    const long = "x".repeat(50);
    expect(mergeNames([], ["", "   ", long])).toEqual(["x".repeat(MAX_NAME_LENGTH)]);
    const many = Array.from({ length: 30 }, (_, i) => `P${i}`);
    expect(mergeNames([], many)).toHaveLength(MAX_SAVED_NAMES);
  });
});

describe("mergeRecentGames", () => {
  it("adds newest first and replaces the same line-up", () => {
    const a = game({ playedAt: 1 });
    const b = game({ mode: "bot", players: ["Ana"], playedAt: 2 });
    const again = game({ players: ["ana", "ben"], playedAt: 3 });
    expect(mergeRecentGames(mergeRecentGames([a], b), again)).toEqual([again, b]);
  });

  it("keeps at most MAX_RECENT_GAMES", () => {
    let list: RecentGame[] = [];
    for (let i = 0; i < 20; i++) list = mergeRecentGames(list, game({ slug: `g${i}`, playedAt: i }));
    expect(list).toHaveLength(MAX_RECENT_GAMES);
    expect(list[0].slug).toBe("g19");
  });
});

describe("createSettings", () => {
  it("defaults to sound on, no names and no recent games", () => {
    const storage = memoryStorage();
    const s = createSettings(() => storage);
    expect(s.muted.get()).toBe(false);
    expect(s.playerNames.get()).toEqual([]);
    expect(s.recentGames.get()).toEqual([]);
    expect(s.motion.get()).toBe("on");
  });

  it("saves mute, names and recent games", () => {
    const storage = memoryStorage();
    const s = createSettings(() => storage);
    s.muted.set(true);
    s.rememberPlayerNames(["Ana", "Ben"]);
    s.addRecentGame(game());
    const reloaded = createSettings(() => storage);
    expect(reloaded.muted.get()).toBe(true);
    expect(reloaded.playerNames.get()).toEqual(["Ana", "Ben"]);
    expect(reloaded.recentGames.get()).toEqual([game()]);
  });

  it("forgets one name and resets everything", () => {
    const storage = memoryStorage();
    const s = createSettings(() => storage);
    s.muted.set(true);
    s.rememberPlayerNames(["Ana", "Ben"]);
    s.addRecentGame(game());
    s.forgetPlayerName(" ana ");
    expect(s.playerNames.get()).toEqual(["Ben"]);
    s.resetAll();
    expect(s.muted.get()).toBe(false);
    expect(s.playerNames.get()).toEqual([]);
    expect(s.recentGames.get()).toEqual([]);
  });

  it("keeps a device history without duplicates", () => {
    const storage = memoryStorage();
    const s = createSettings(() => storage);
    const record = {
      id: "game-0001",
      slug: "tic-tac-toe",
      mode: "local" as const,
      playedAt: 5,
      players: [{ name: "Ana" }, { name: "Ben" }],
      me: 0,
      result: { status: "draw" as const },
    };
    s.addToHistory(record);
    s.addToHistory(record);
    expect(s.history.get()).toEqual([record]);
    s.resetAll();
    expect(s.history.get()).toEqual([]);
  });

  it("keeps the best puzzle time per variant", () => {
    const storage = memoryStorage();
    const s = createSettings(() => storage);
    expect(s.recordPuzzleTime("35", 90_000)).toBe(true);
    expect(s.recordPuzzleTime("35", 95_000)).toBe(false);
    expect(s.recordPuzzleTime("35", 80_000)).toBe(true);
    expect(s.puzzleBest.get()).toEqual({ "35": 80_000 });
  });

  it("keeps the best arcade score per game and forgets it on reset", () => {
    const storage = memoryStorage({ "babypandas:best-scores": '{"rock-blaster":500,"bad key!":9}' });
    const s = createSettings(() => storage);
    expect(s.bestScores.get()).toEqual({ "rock-blaster": 500 });
    expect(s.recordBestScore("rock-blaster", 400)).toBe(false);
    expect(s.recordBestScore("rock-blaster", 1200)).toBe(true);
    expect(createSettings(() => storage).bestScores.get()).toEqual({ "rock-blaster": 1200 });
    s.resetAll();
    expect(s.bestScores.get()).toEqual({});
  });

  it("saves the animations choice and rejects unknown values", () => {
    const storage = memoryStorage({ "babypandas:motion": '"sometimes"' });
    const s = createSettings(() => storage);
    expect(s.motion.get()).toBe("on");
    s.motion.set("auto");
    expect(createSettings(() => storage).motion.get()).toBe("auto");
  });

  it("ignores bad entries in stored data", () => {
    const s = createSettings(() =>
      memoryStorage({
        "babypandas:muted": '"yes"',
        "babypandas:player-names": '["Ana", 4, ""]',
        "babypandas:recent-games": JSON.stringify([game(), { slug: "x", mode: "space", playedAt: 1 }, null]),
      }),
    );
    expect(s.muted.get()).toBe(false);
    expect(s.playerNames.get()).toEqual(["Ana"]);
    expect(s.recentGames.get()).toEqual([game()]);
  });
});

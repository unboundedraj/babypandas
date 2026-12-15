import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  createGame,
  endGame,
  eraOf,
  filterPool,
  getResult,
  guessed,
  missed,
  nextTurn,
  parseSettings,
  rematch,
  settingsToParams,
  skip,
  startTurn,
  wordCount,
  type CharadesSettings,
  type CharadesState,
  type Movie,
} from "./engine";
import { LIBRARY } from "./library";

const lib: Movie[] = [
  { title: "Lagaan", year: 2001, origin: "bollywood", easy: true },
  { title: "Sholay", year: 1975, origin: "bollywood", easy: true },
  { title: "Aakrosh", year: 1980, origin: "bollywood", easy: false },
  { title: "Andhadhun", year: 2018, origin: "bollywood", easy: true },
  { title: "Titanic", year: 1997, origin: "hollywood", easy: true },
  { title: "The Abyss", year: 1989, origin: "hollywood", easy: false },
  { title: "Barbie", year: 2023, origin: "hollywood", easy: true },
  { title: "Nightcrawler", year: 2014, origin: "hollywood", easy: false },
];

const settings = (s: Partial<CharadesSettings> = {}): CharadesSettings => ({ ...DEFAULT_SETTINGS, ...s });

/** Plays one turn: start, then guessed or missed, then next. */
function turn(s: CharadesState, ok: boolean): CharadesState {
  const acting = startTurn(s);
  return nextTurn(ok ? guessed(acting, 30) : missed(acting, 90));
}

describe("charades engine", () => {
  it("filters by origin, difficulty and era, and never comes back empty", () => {
    expect(filterPool(lib, { origins: ["bollywood"], difficulty: "mixed", eras: [] })).toHaveLength(4);
    expect(filterPool(lib, { origins: ["hollywood"], difficulty: "easy", eras: [] }).map((m) => m.title)).toEqual(["Titanic", "Barbie"]);
    expect(filterPool(lib, { origins: ["bollywood", "hollywood"], difficulty: "hard", eras: ["modern"] }).map((m) => m.title)).toEqual(["Nightcrawler"]);
    expect(filterPool(lib, { origins: ["bollywood"], difficulty: "hard", eras: ["modern"] }).length).toBeGreaterThan(0);
    expect(eraOf(1989)).toBe("classic");
    expect(eraOf(1990)).toBe("nineties");
    expect(eraOf(2010)).toBe("modern");
  });

  it("starts with team 1 ready and scores at zero", () => {
    const s = createGame(lib, ["Blue", "Pink"], settings(), 7);
    expect(s.phase).toBe("ready");
    expect(s.team).toBe(0);
    expect(s.scores).toEqual([0, 0]);
    expect(s.round).toBe(1);
  });

  it("names empty teams and keeps 2 to 4 teams", () => {
    expect(createGame(lib, ["", "  "], settings(), 1).teams).toEqual(["Team 1", "Team 2"]);
    expect(createGame(lib, ["Solo"], settings(), 1).teams).toHaveLength(2);
    expect(createGame(lib, ["A", "B", "C", "D", "E"], settings(), 1).teams).toHaveLength(4);
  });

  it("scores a guessed film for the acting team only", () => {
    let s = startTurn(createGame(lib, ["Blue", "Pink"], settings(), 3));
    expect(s.phase).toBe("acting");
    expect(s.current).not.toBeNull();
    s = guessed(s, 42);
    expect(s.scores).toEqual([1, 0]);
    expect(s.phase).toBe("result");
    expect(s.log[0]).toMatchObject({ team: 0, guessed: true, seconds: 42 });
  });

  it("a missed film scores nothing", () => {
    const s = missed(startTurn(createGame(lib, ["Blue", "Pink"], settings(), 3)), 90);
    expect(s.scores).toEqual([0, 0]);
    expect(s.log[0].guessed).toBe(false);
  });

  it("allows only the set number of skips, and logs them", () => {
    let s = startTurn(createGame(lib, ["Blue", "Pink"], settings({ skips: 1 }), 5));
    const first = s.current;
    s = skip(s);
    expect(s.current).not.toBe(first);
    expect(s.skipsLeft).toBe(0);
    expect(skip(s)).toBe(s);
    s = guessed(s, 10);
    expect(s.log[0].skipped).toEqual([first]);
    const none = startTurn(createGame(lib, ["Blue", "Pink"], settings({ skips: 0 }), 5));
    expect(skip(none)).toBe(none);
  });

  it("never repeats a film until the pool runs out", () => {
    let s = createGame(lib, ["Blue", "Pink"], settings(), 11);
    const seen: string[] = [];
    for (let i = 0; i < lib.length; i++) {
      s = startTurn(s);
      seen.push(s.current!.title);
      s = nextTurn(guessed(s, 5));
      if (s.phase === "over") break;
    }
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("reshuffles when every film is used, without handing the same one straight back", () => {
    let s = createGame(lib.slice(0, 2), ["Blue", "Pink"], settings({ rounds: 10 }), 2);
    let last = "";
    for (let i = 0; i < 12; i++) {
      s = startTurn(s);
      expect(s.current!.title).not.toBe(last);
      last = s.current!.title;
      s = nextTurn(missed(s, 1));
    }
  });

  it("rotates teams and rounds, then ends after the set rounds", () => {
    let s = createGame(lib, ["A", "B", "C"], settings({ rounds: 3 }), 9);
    const order: string[] = [];
    while (s.phase !== "over") {
      order.push(`${s.round}${s.teams[s.team]}`);
      s = turn(s, true);
    }
    expect(order).toEqual(["1A", "1B", "1C", "2A", "2B", "2C", "3A", "3B", "3C"]);
    expect(getResult(s)).toEqual({ status: "draw" });
  });

  it("the highest score wins, and ties share the win", () => {
    let s = createGame(lib, ["A", "B", "C"], settings({ rounds: 3 }), 9);
    const plan = [true, false, true, true, false, false, false, false, true]; // A 2, B 0, C 2
    for (const ok of plan) s = turn(s, ok);
    expect(s.phase).toBe("over");
    expect(s.scores).toEqual([2, 0, 2]);
    expect(getResult(s)).toEqual({ status: "win", winners: [0, 2] });
  });

  it("ignores actions in the wrong phase", () => {
    const s = createGame(lib, ["A", "B"], settings(), 1);
    expect(guessed(s, 3)).toBe(s);
    expect(skip(s)).toBe(s);
    expect(nextTurn(s)).toBe(s);
    const acting = startTurn(s);
    expect(startTurn(acting)).toBe(acting);
    expect(endGame(acting)).toBe(acting);
    expect(getResult(s)).toEqual({ status: "playing" });
  });

  it("clamps the seconds used to the turn length", () => {
    const s = guessed(startTurn(createGame(lib, ["A", "B"], settings({ turnSeconds: 60 }), 1)), 500);
    expect(s.log[0].seconds).toBe(60);
  });

  it("ends early on request and finds the leader", () => {
    let s = turn(createGame(lib, ["A", "B"], settings(), 1), true);
    s = endGame(s);
    expect(getResult(s)).toEqual({ status: "win", winners: [0] });
  });

  it("rematch resets scores and lets the next team act first", () => {
    let s = createGame(lib, ["A", "B"], settings({ rounds: 3 }), 1);
    while (s.phase !== "over") s = turn(s, true);
    const r = rematch(s, 99);
    expect(r.scores).toEqual([0, 0]);
    expect(r.team).toBe(1);
    expect(r.phase).toBe("ready");
    expect(r.log).toEqual([]);
    expect(turn(turn(r, true), true).round).toBe(2);
  });

  it("never changes the old state", () => {
    const s = createGame(lib, ["A", "B"], settings(), 4);
    const before = JSON.stringify(s);
    const a = startTurn(s);
    const b = JSON.stringify(a);
    skip(a);
    guessed(a, 3);
    expect(JSON.stringify(s)).toBe(before);
    expect(JSON.stringify(a)).toBe(b);
  });

  it("counts words the way actors signal them", () => {
    expect(wordCount("Mission: Impossible 2")).toBe(3);
    expect(wordCount("Kabhi Khushi Kabhie Gham...")).toBe(4);
    expect(wordCount("Star Wars: Episode II – Attack of the Clones")).toBe(8);
  });

  it("round-trips settings through the URL and defaults bad values", () => {
    const s = settings({ origins: ["hollywood"], difficulty: "hard", eras: ["classic", "modern"], turnSeconds: 60, rounds: 10, skips: 2 });
    const q = settingsToParams(s, ["Blue", "Pink", "Mint"]);
    expect(parseSettings(q)).toEqual({ settings: s, teams: ["Blue", "Pink", "Mint"] });
    const bad = parseSettings(new URLSearchParams("films=x&level=?&time=7&rounds=4&skips=9&eras=old,old"));
    expect(bad.settings).toEqual(DEFAULT_SETTINGS);
    expect(bad.teams).toEqual(["Team 1", "Team 2"]);
  });

  it("the built-in library has both origins and clean entries", () => {
    expect(LIBRARY.filter((m) => m.origin === "bollywood").length).toBeGreaterThanOrEqual(900);
    expect(LIBRARY.filter((m) => m.origin === "hollywood").length).toBeGreaterThanOrEqual(900);
    for (const m of LIBRARY) {
      expect(m.title.trim()).toBe(m.title);
      expect(m.year).toBeGreaterThanOrEqual(1930);
    }
    for (const origin of ["bollywood", "hollywood"] as const) {
      for (const difficulty of ["easy", "hard"] as const) {
        expect(filterPool(LIBRARY, { origins: [origin], difficulty, eras: [] }).length).toBeGreaterThan(200);
      }
    }
  });
});

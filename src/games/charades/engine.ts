/**
 * Dumb Charades: a party helper on one device. Teams take turns; each turn
 * one actor gets one film (with a set number of free skips) and acts it out
 * before the timer ends. A guessed film scores 1 point. After the set number
 * of rounds, the highest score wins (ties share the win).
 *
 * Plain TypeScript, no React or browser APIs. Every function returns a new
 * state and never changes the old one. The timer lives in the UI, which
 * reports the seconds used.
 */

export type Origin = "bollywood" | "hollywood";
export type Difficulty = "easy" | "mixed" | "hard";
export type Era = "classic" | "nineties" | "modern";

export const ORIGINS: readonly Origin[] = ["bollywood", "hollywood"];
export const DIFFICULTIES: readonly Difficulty[] = ["easy", "mixed", "hard"];
export const ERAS: readonly Era[] = ["classic", "nineties", "modern"];
export const TURN_SECONDS = [60, 90, 120] as const;
export const ROUND_OPTIONS = [3, 5, 10] as const;
export const SKIP_OPTIONS = [0, 1, 2] as const;
export const MIN_TEAMS = 2;
export const MAX_TEAMS = 4;

export type TurnSeconds = (typeof TURN_SECONDS)[number];
export type Rounds = (typeof ROUND_OPTIONS)[number];
export type Skips = (typeof SKIP_OPTIONS)[number];

/** Films released before 1990, 1990–2009, and from 2010 on. */
export function eraOf(year: number): Era {
  return year < 1990 ? "classic" : year < 2010 ? "nineties" : "modern";
}

export interface Movie {
  title: string;
  year: number;
  origin: Origin;
  easy: boolean;
}

export interface CharadesSettings {
  origins: Origin[];
  difficulty: Difficulty;
  /** Empty means every era. */
  eras: Era[];
  turnSeconds: TurnSeconds;
  rounds: Rounds;
  /** Free skips per turn. */
  skips: Skips;
}

export const DEFAULT_SETTINGS: CharadesSettings = {
  origins: ["bollywood", "hollywood"],
  difficulty: "mixed",
  eras: [],
  turnSeconds: 90,
  rounds: 5,
  skips: 1,
};

export interface TurnLog {
  team: number;
  round: number;
  film: Movie;
  guessed: boolean;
  seconds: number;
  /** Films skipped this turn, in order. */
  skipped: Movie[];
}

export type Phase = "ready" | "acting" | "result" | "over";

export interface CharadesState {
  teams: string[];
  settings: CharadesSettings;
  scores: number[];
  /** 1-based. */
  round: number;
  team: number;
  /** Team that acts first in every round. */
  firstTeam: number;
  phase: Phase;
  /** Films still to draw, as indexes into `pool`, last one drawn first. */
  deck: number[];
  pool: Movie[];
  current: Movie | null;
  skipsLeft: number;
  skippedThisTurn: Movie[];
  log: TurnLog[];
  seed: number;
}

/** A tiny seeded random generator (mulberry32), so shuffles can be tested. */
function nextRandom(seed: number): [number, number] {
  let t = (seed + 0x6d2b79f5) | 0;
  const next = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

export function shuffle(count: number, seed: number): { order: number[]; seed: number } {
  const order = Array.from({ length: count }, (_, i) => i);
  let s = seed;
  for (let i = order.length - 1; i > 0; i--) {
    const [r, n] = nextRandom(s);
    s = n;
    const j = Math.floor(r * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { order, seed: s };
}

/** Films that match the settings. Never empty: it widens the filters until something matches. */
export function filterPool(library: Movie[], s: Pick<CharadesSettings, "origins" | "difficulty" | "eras">): Movie[] {
  const origins = s.origins.length ? s.origins : ORIGINS;
  const byOrigin = library.filter((m) => origins.includes(m.origin));
  const byEra = s.eras.length ? byOrigin.filter((m) => s.eras.includes(eraOf(m.year))) : byOrigin;
  const byLevel = byEra.filter((m) => (s.difficulty === "easy" ? m.easy : s.difficulty === "hard" ? !m.easy : true));
  if (byLevel.length) return byLevel;
  if (byEra.length) return byEra;
  return byOrigin.length ? byOrigin : library;
}

export function cleanTeams(names: string[]): string[] {
  const teams = names
    .slice(0, MAX_TEAMS)
    .map((n, i) => n.trim().slice(0, 24) || `Team ${i + 1}`);
  while (teams.length < MIN_TEAMS) teams.push(`Team ${teams.length + 1}`);
  return teams;
}

export function createGame(
  library: Movie[],
  teamNames: string[],
  settings: CharadesSettings,
  seed: number,
  firstTeam = 0,
): CharadesState {
  const teams = cleanTeams(teamNames);
  const pool = filterPool(library, settings);
  const { order, seed: next } = shuffle(pool.length, seed);
  return {
    teams,
    settings,
    scores: teams.map(() => 0),
    round: 1,
    team: firstTeam % teams.length,
    firstTeam: firstTeam % teams.length,
    phase: "ready",
    deck: order,
    pool,
    current: null,
    skipsLeft: settings.skips,
    skippedThisTurn: [],
    log: [],
    seed: next,
  };
}

/** Takes the next film; reshuffles the pool when every film has been used. */
function draw(state: CharadesState): Pick<CharadesState, "deck" | "current" | "seed"> {
  let deck = state.deck;
  let seed = state.seed;
  if (deck.length === 0) {
    const fresh = shuffle(state.pool.length, seed);
    deck = fresh.order;
    seed = fresh.seed;
    // Don't hand the same film straight back.
    const previous = state.current ?? state.log.at(-1)?.film;
    if (deck.length > 1 && previous && state.pool[deck[deck.length - 1]].title === previous.title) {
      deck = [deck[deck.length - 1], ...deck.slice(0, -1)];
    }
  }
  const index = deck[deck.length - 1];
  return { deck: deck.slice(0, -1), current: state.pool[index], seed };
}

export function startTurn(state: CharadesState): CharadesState {
  if (state.phase !== "ready") return state;
  return { ...state, ...draw(state), phase: "acting", skipsLeft: state.settings.skips, skippedThisTurn: [] };
}

export function skip(state: CharadesState): CharadesState {
  if (state.phase !== "acting" || state.skipsLeft <= 0 || !state.current) return state;
  return {
    ...state,
    ...draw(state),
    skipsLeft: state.skipsLeft - 1,
    skippedThisTurn: [...state.skippedThisTurn, state.current],
  };
}

function endTurn(state: CharadesState, guessed: boolean, seconds: number): CharadesState {
  if (state.phase !== "acting" || !state.current) return state;
  const used = Math.max(0, Math.min(state.settings.turnSeconds, Math.round(seconds)));
  const scores = guessed ? state.scores.map((n, i) => (i === state.team ? n + 1 : n)) : state.scores;
  const log: TurnLog = {
    team: state.team,
    round: state.round,
    film: state.current,
    guessed,
    seconds: used,
    skipped: state.skippedThisTurn,
  };
  return { ...state, scores, phase: "result", log: [...state.log, log] };
}

export const guessed = (state: CharadesState, seconds: number) => endTurn(state, true, seconds);
/** Time ran out, or the team gave up. */
export const missed = (state: CharadesState, seconds: number) => endTurn(state, false, seconds);

/** Moves on from a turn's result to the next team, the next round, or the end. */
export function nextTurn(state: CharadesState): CharadesState {
  if (state.phase !== "result") return state;
  const team = (state.team + 1) % state.teams.length;
  const roundOver = team === state.firstTeam;
  if (roundOver && state.round >= state.settings.rounds) {
    return { ...state, phase: "over", current: null };
  }
  return { ...state, team, round: roundOver ? state.round + 1 : state.round, phase: "ready", current: null };
}

/** Ends the game now (after the current turn's result), e.g. when the party breaks up. */
export function endGame(state: CharadesState): CharadesState {
  if (state.phase === "acting") return state;
  return { ...state, phase: "over", current: null };
}

export type CharadesResult = { status: "playing" } | { status: "win"; winners: number[] } | { status: "draw" };

export function getResult(state: CharadesState): CharadesResult {
  if (state.phase !== "over") return { status: "playing" };
  const best = Math.max(...state.scores);
  const winners = state.scores.flatMap((n, i) => (n === best ? [i] : []));
  return winners.length === state.teams.length ? { status: "draw" } : { status: "win", winners };
}

/** Same teams and settings, a fresh shuffle, and the next team acts first. */
export function rematch(state: CharadesState, seed: number): CharadesState {
  const fresh = shuffle(state.pool.length, seed);
  return {
    ...state,
    scores: state.teams.map(() => 0),
    round: 1,
    team: (state.firstTeam + 1) % state.teams.length,
    firstTeam: (state.firstTeam + 1) % state.teams.length,
    phase: "ready",
    deck: fresh.order,
    current: null,
    skipsLeft: state.settings.skips,
    skippedThisTurn: [],
    log: [],
    seed: fresh.seed,
  };
}

/** Words in a title, as actors signal them ("Mission: Impossible 2" → 3). */
export function wordCount(title: string): number {
  return title.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/* ---------- Settings in the URL (never throws; defaults anything invalid) ---------- */

const pick = <T extends string | number>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;

export function settingsToParams(s: CharadesSettings, teams: string[]): URLSearchParams {
  const q = new URLSearchParams();
  for (const t of teams) q.append("team", t);
  q.set("films", s.origins.length === 2 ? "both" : s.origins[0]);
  q.set("level", s.difficulty);
  if (s.eras.length) q.set("eras", s.eras.join(","));
  q.set("time", String(s.turnSeconds));
  q.set("rounds", String(s.rounds));
  q.set("skips", String(s.skips));
  return q;
}

export function parseSettings(q: URLSearchParams): { settings: CharadesSettings; teams: string[] } {
  const films = q.get("films");
  const origins: Origin[] = films === "bollywood" || films === "hollywood" ? [films] : ["bollywood", "hollywood"];
  const eras = (q.get("eras") ?? "")
    .split(",")
    .filter((e): e is Era => ERAS.includes(e as Era))
    .filter((e, i, all) => all.indexOf(e) === i);
  return {
    settings: {
      origins,
      difficulty: pick(q.get("level"), DIFFICULTIES, DEFAULT_SETTINGS.difficulty),
      eras: eras.length === ERAS.length ? [] : eras,
      turnSeconds: pick(Number(q.get("time")), TURN_SECONDS, DEFAULT_SETTINGS.turnSeconds),
      rounds: pick(Number(q.get("rounds")), ROUND_OPTIONS, DEFAULT_SETTINGS.rounds),
      skips: pick(Number(q.get("skips")), SKIP_OPTIONS, DEFAULT_SETTINGS.skips),
    },
    teams: cleanTeams(q.getAll("team")),
  };
}

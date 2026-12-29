/**
 * Everything babypandas remembers on this device. No accounts, no server (yet:
 * optional accounts may later sync this data; guests keep working without one).
 * The theme is stored by next-themes under THEME_STORAGE_KEY.
 */
import { GAME_MODES, type GameMode } from "@/games/types";
import { MOTION_STORAGE_KEY, type MotionPreference } from "./motion";
import { parseGameRecord, type GameRecord } from "./stats/types";
import { createLocalStore, STORAGE_PREFIX, type StorageLike } from "./storage";

export const THEME_STORAGE_KEY = `${STORAGE_PREFIX}theme`;

export const MAX_NAME_LENGTH = 20;
export const MAX_SAVED_NAMES = 12;
export const MAX_RECENT_GAMES = 10;
/** Finished games kept on the device for guests' stats. */
export const MAX_HISTORY = 300;

export interface RecentGame {
  slug: string;
  mode: GameMode;
  players: string[];
  /** Milliseconds since epoch. */
  playedAt: number;
}

const MODES: readonly GameMode[] = GAME_MODES;

export function cleanName(name: string): string {
  return name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME_LENGTH);
}

function parseNames(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .filter((n): n is string => typeof n === "string")
    .map(cleanName)
    .filter(Boolean)
    .slice(0, MAX_SAVED_NAMES);
}

function parseRecentGames(raw: unknown): RecentGame[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const games: RecentGame[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { slug, mode, players, playedAt } = item as Record<string, unknown>;
    if (typeof slug !== "string" || !slug) continue;
    if (!MODES.includes(mode as GameMode)) continue;
    if (typeof playedAt !== "number" || !Number.isFinite(playedAt)) continue;
    games.push({
      slug,
      mode: mode as GameMode,
      players: parseNames(players) ?? [],
      playedAt,
    });
  }
  return games.slice(0, MAX_RECENT_GAMES);
}

function parseHistory(raw: unknown): GameRecord[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.map(parseGameRecord).filter((r): r is GameRecord => Boolean(r)).slice(0, MAX_HISTORY);
}

/** Newest first, no duplicate ids, capped. */
export function mergeHistory(saved: GameRecord[], record: GameRecord): GameRecord[] {
  return [record, ...saved.filter((r) => r.id !== record.id)].slice(0, MAX_HISTORY);
}

/** Newest names first, no duplicates (case-insensitive), capped. */
export function mergeNames(saved: string[], used: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const name of [...used.map(cleanName), ...saved]) {
    const id = name.toLocaleLowerCase();
    if (!name || seen.has(id)) continue;
    seen.add(id);
    result.push(name);
  }
  return result.slice(0, MAX_SAVED_NAMES);
}

/** Newest first; the same game, mode and line-up appears once. */
export function mergeRecentGames(saved: RecentGame[], game: RecentGame): RecentGame[] {
  const entry = { ...game, players: game.players.map(cleanName).filter(Boolean) };
  const sameLineUp = (g: RecentGame) =>
    g.slug === entry.slug &&
    g.mode === entry.mode &&
    g.players.join("\n").toLocaleLowerCase() === entry.players.join("\n").toLocaleLowerCase();
  return [entry, ...saved.filter((g) => !sameLineUp(g))].slice(0, MAX_RECENT_GAMES);
}

export function createSettings(storage?: () => StorageLike | null) {
  const muted = createLocalStore<boolean>({
    key: `${STORAGE_PREFIX}muted`,
    defaultValue: false,
    parse: (v) => (typeof v === "boolean" ? v : undefined),
    storage,
  });
  const playerNames = createLocalStore<string[]>({
    key: `${STORAGE_PREFIX}player-names`,
    defaultValue: [],
    parse: parseNames,
    storage,
  });
  const recentGames = createLocalStore<RecentGame[]>({
    key: `${STORAGE_PREFIX}recent-games`,
    defaultValue: [],
    parse: parseRecentGames,
    storage,
  });

  const motion = createLocalStore<MotionPreference>({
    key: MOTION_STORAGE_KEY,
    defaultValue: "on",
    parse: (v) => (v === "auto" || v === "on" || v === "off" ? v : undefined),
    storage,
  });
  /** Fastest solve per puzzle variant (e.g. "35"), in ms, on this device. */
  const puzzleBest = createLocalStore<Record<string, number>>({
    key: `${STORAGE_PREFIX}puzzle-best`,
    defaultValue: {},
    parse: (v) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).filter(([k, ms]) => /^\d{1,3}$/.test(k) && typeof ms === "number" && ms > 0))
        : undefined,
    storage,
  });
  /** Highest score per arcade game (by slug) on this device. */
  const bestScores = createLocalStore<Record<string, number>>({
    key: `${STORAGE_PREFIX}best-scores`,
    defaultValue: {},
    parse: (v) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).filter(([k, n]) => /^[a-z0-9-]{1,40}$/.test(k) && typeof n === "number" && Number.isFinite(n) && n > 0))
        : undefined,
    storage,
  });
  /** Fastest time per game level (e.g. "bamboo-sweeper-easy"), in ms, on this device. */
  const bestTimes = createLocalStore<Record<string, number>>({
    key: `${STORAGE_PREFIX}best-times`,
    defaultValue: {},
    parse: (v) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).filter(([k, n]) => /^[a-z0-9-]{1,40}$/.test(k) && typeof n === "number" && Number.isFinite(n) && n > 0))
        : undefined,
    storage,
  });
  const history = createLocalStore<GameRecord[]>({
    key: `${STORAGE_PREFIX}history`,
    defaultValue: [],
    parse: parseHistory,
    storage,
  });

  return {
    muted,
    playerNames,
    recentGames,
    history,
    motion,
    puzzleBest,
    bestScores,
    bestTimes,
    /** Save a score; returns true if it beats the best on this device. */
    recordBestScore(slug: string, score: number) {
      const best = bestScores.get()[slug] ?? 0;
      if (score <= best) return false;
      bestScores.set((all) => ({ ...all, [slug]: score }));
      return true;
    },
    /** Save a time for a game level; returns true if it is a new best. */
    recordBestTime(key: string, ms: number) {
      const best = bestTimes.get()[key];
      if (best !== undefined && best <= ms) return false;
      bestTimes.set((all) => ({ ...all, [key]: ms }));
      return true;
    },
    /** Save a solve time; returns true if it is a new best. */
    recordPuzzleTime(variant: string, ms: number) {
      const best = puzzleBest.get()[variant];
      if (best !== undefined && best <= ms) return false;
      puzzleBest.set((all) => ({ ...all, [variant]: ms }));
      return true;
    },
    addToHistory(record: GameRecord) {
      history.set((saved) => mergeHistory(saved, record));
    },
    rememberPlayerNames(names: string[]) {
      playerNames.set((saved) => mergeNames(saved, names));
    },
    addRecentGame(game: RecentGame) {
      recentGames.set((saved) => mergeRecentGames(saved, game));
    },
    forgetPlayerName(name: string) {
      const id = cleanName(name).toLocaleLowerCase();
      playerNames.set((saved) => saved.filter((n) => n.toLocaleLowerCase() !== id));
    },
    /** Forget everything saved on this device except the theme. */
    resetAll() {
      muted.reset();
      playerNames.reset();
      recentGames.reset();
      history.reset();
      motion.reset();
      puzzleBest.reset();
      bestScores.reset();
      bestTimes.reset();
    },
  };
}

/** The app-wide settings, backed by localStorage. */
export const settings = createSettings();

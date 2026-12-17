/**
 * What the landing page and the /games catalog show: every registered game,
 * plus planned games marked "coming soon". Pages read only from here.
 */
import { plannedGames } from "./planned";
import { games } from "./registry";
import { GAME_MODES, type GameCategory, type GameMeta, type GameMode, type GameThumbnail } from "./types";

export type CatalogStatus = "available" | "coming-soon";

export interface CatalogEntry {
  meta: GameMeta;
  status: CatalogStatus;
  Thumbnail?: GameThumbnail;
}

export function catalogEntries(): CatalogEntry[] {
  const available: CatalogEntry[] = games.map((g) => ({ meta: g.meta, status: "available", Thumbnail: g.Thumbnail }));
  const taken = new Set(available.map((e) => e.meta.slug));
  const planned: CatalogEntry[] = plannedGames
    .filter((p) => !taken.has(p.meta.slug))
    .map((p) => ({ meta: p.meta, status: "coming-soon", Thumbnail: p.Thumbnail }));
  return [...available, ...planned];
}

export function featuredEntries(): CatalogEntry[] {
  return catalogEntries().filter((e) => e.meta.featured);
}

export type PlayerCountFilter = "1" | "2" | "3" | "4+";

export interface CatalogFilters {
  players?: PlayerCountFilter;
  mode?: GameMode;
  category?: GameCategory;
}

export const PLAYER_COUNT_FILTERS: readonly PlayerCountFilter[] = ["1", "2", "3", "4+"];
export const MODE_FILTERS: readonly GameMode[] = GAME_MODES;
export const CATEGORIES: readonly GameCategory[] = ["classic", "arcade", "strategy", "party", "board", "card", "word", "fun"];

export function supportsPlayerCount(meta: GameMeta, filter: PlayerCountFilter): boolean {
  if (filter === "4+") return meta.maxPlayers >= 4;
  const n = Number(filter);
  return meta.minPlayers <= n && meta.maxPlayers >= n;
}

export function filterCatalog(entries: CatalogEntry[], filters: CatalogFilters): CatalogEntry[] {
  return entries.filter(({ meta }) => {
    if (filters.players && !supportsPlayerCount(meta, filters.players)) return false;
    if (filters.mode && !meta.modes.includes(filters.mode)) return false;
    if (filters.category && meta.category !== filters.category) return false;
    return true;
  });
}

/** Read filters from URL search params, ignoring unknown values. */
export function parseFilters(params: { get(name: string): string | null }): CatalogFilters {
  const pick = <T extends string>(value: string | null, allowed: readonly T[]) =>
    allowed.includes(value as T) ? (value as T) : undefined;
  return {
    players: pick(params.get("players"), PLAYER_COUNT_FILTERS),
    mode: pick(params.get("mode"), MODE_FILTERS),
    category: pick(params.get("category"), CATEGORIES),
  };
}

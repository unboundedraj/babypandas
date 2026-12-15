/**
 * The built-in film library (src/games/charades/movies.json), built from
 * Wikidata (CC0) by scripts/build-charades-movies.mjs. Ships with the site,
 * so the game works offline.
 */
import data from "./movies.json";
import type { Movie, Origin } from "./engine";

type Row = [string, number, number];

function rows(origin: Origin, list: unknown): Movie[] {
  if (!Array.isArray(list)) return [];
  return (list as Row[]).map(([title, year, easy]) => ({ title, year, origin, easy: easy === 1 }));
}

export const LIBRARY: Movie[] = [...rows("bollywood", data.bollywood), ...rows("hollywood", data.hollywood)];

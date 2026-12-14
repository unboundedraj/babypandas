/**
 * Central list of games. To add a game, create `src/games/<slug>/` and add its
 * definition here. Landing page and catalog read only from this file.
 */
import type { AnyGameDefinition, GameMeta } from "./types";

export const games: AnyGameDefinition[] = [];

export function getGame(slug: string): AnyGameDefinition | undefined {
  return games.find((g) => g.meta.slug === slug);
}

export function allGameMeta(): GameMeta[] {
  return games.map((g) => g.meta);
}

export function featuredGameMeta(): GameMeta[] {
  return allGameMeta().filter((m) => m.featured);
}

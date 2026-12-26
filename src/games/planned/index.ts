/**
 * Games that are planned but not built yet, shown as "Coming soon" cards.
 * When a game is built, add it to the registry and remove it from this list.
 * Empty for now: every planned game has been built. Ideas live in docs/game-ideas.md.
 */
import type { GameMeta, GameThumbnail } from "../types";

export interface PlannedGame {
  meta: GameMeta;
  Thumbnail?: GameThumbnail;
}

export const plannedGames: PlannedGame[] = [];

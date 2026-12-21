import type { GameCategory, GameMeta, GameMode } from "./types";

export const modeLabels: Record<GameMode, string> = {
  solo: "Solo",
  local: "Pass & Play",
  bot: "Vs Bot",
  online: "Online",
};

export const categoryLabels: Record<GameCategory, string> = {
  classic: "Classic",
  strategy: "Strategy",
  party: "Party",
  board: "Board",
  card: "Card",
  word: "Word",
  arcade: "Arcade",
  fun: "Fun",
};

export function playerCountLabel({ minPlayers, maxPlayers, playerCounts }: Pick<GameMeta, "minPlayers" | "maxPlayers" | "playerCounts">): string {
  if (playerCounts) return `${playerCounts.join(" or ")} players`;
  if (minPlayers === maxPlayers) return minPlayers === 1 ? "1 player" : `${minPlayers} players`;
  return `${minPlayers}–${maxPlayers} players`;
}

export function durationLabel(minutes: number): string {
  return `${minutes}\u00a0min`;
}

import type { GameCategory, GameMeta, GameMode } from "./types";

export const modeLabels: Record<GameMode, string> = {
  local: "Pass & play",
  bot: "Vs bot",
  online: "Online",
};

export const categoryLabels: Record<GameCategory, string> = {
  classic: "Classic",
  strategy: "Strategy",
  party: "Party",
  board: "Board",
  card: "Card",
  word: "Word",
};

export function playerCountLabel({ minPlayers, maxPlayers }: Pick<GameMeta, "minPlayers" | "maxPlayers">): string {
  if (minPlayers === maxPlayers) return `${minPlayers} players`;
  return `${minPlayers}–${maxPlayers} players`;
}

export function durationLabel(minutes: number): string {
  return `${minutes}\u00a0min`;
}

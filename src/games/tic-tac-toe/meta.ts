import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "tic-tac-toe",
  name: "Tic-Tac-Toe",
  tagline: "Three in a row wins.",
  description:
    "Take turns placing X and O on a 3 by 3 grid. The first player to line up three marks across, down or diagonally wins.",
  minPlayers: 2,
  maxPlayers: 2,
  modes: ["local", "bot", "online"],
  category: "classic",
  avgDurationMin: 2,
  featured: true,
};

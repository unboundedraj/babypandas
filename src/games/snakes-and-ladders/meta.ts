import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "snakes-and-ladders",
  name: "Snakes & Ladders",
  tagline: "Climb ladders, dodge snakes.",
  description: "Roll and move along 100 squares. Ladders lift you up, snakes slide you down, and the first to land exactly on 100 wins.",
  minPlayers: 2,
  maxPlayers: 4,
  modes: ["local", "bot", "online"],
  category: "board",
  avgDurationMin: 15,
  featured: true,
};

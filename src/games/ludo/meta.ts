import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "ludo",
  name: "Ludo",
  tagline: "Roll, race your four tokens home.",
  description: "The classic race for 2 to 4. Roll a 6 to bring a token out, knock rivals back home, and be first to get all four tokens to the centre.",
  minPlayers: 2,
  maxPlayers: 4,
  modes: ["local", "bot", "online"],
  category: "board",
  avgDurationMin: 25,
  featured: true,
};

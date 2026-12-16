import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "pool",
  name: "8-Ball Pool",
  tagline: "Clear your group, then sink the 8.",
  description: "A top-down pool table for two. Pot all your solids or stripes, then call a pocket and sink the black 8 to win.",
  minPlayers: 2,
  maxPlayers: 2,
  modes: ["local", "bot", "online"],
  category: "classic",
  avgDurationMin: 15,
  featured: true,
};

import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "jigsaw",
  name: "Jigsaw Puzzle",
  tagline: "Snap the pieces, finish the picture.",
  description: "Pick a picture or upload your own, choose how many pieces, and drag them into the box. Pieces lock in place when they fit.",
  minPlayers: 1,
  maxPlayers: 8,
  modes: ["solo", "online"],
  category: "classic",
  avgDurationMin: 10,
  featured: true,
};

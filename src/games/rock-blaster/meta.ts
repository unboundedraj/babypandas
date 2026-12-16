import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "rock-blaster",
  name: "Rock Blaster",
  tagline: "Blast the rocks, dodge the saucers.",
  description:
    "Fly a little neon ship through a field of drifting rocks. Big rocks split into smaller ones, saucers fire back, and hyperspace gets you out of a tight spot. Play solo for a best score, or race up to 3 friends online.",
  minPlayers: 1,
  maxPlayers: 4,
  modes: ["solo", "online"],
  category: "arcade",
  avgDurationMin: 5,
  featured: true,
};

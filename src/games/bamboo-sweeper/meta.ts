import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "bamboo-sweeper",
  name: "Bamboo Sweeper",
  tagline: "Clear the patch, skip the mud.",
  description:
    "Clear a bamboo patch tile by tile without stepping into a hidden mud pit. Every tile you open shows how many pits touch it, so read the numbers, plant markers on the pits and clear the patch against the clock.",
  minPlayers: 1,
  maxPlayers: 1,
  modes: ["solo"],
  category: "classic",
  avgDurationMin: 5,
};

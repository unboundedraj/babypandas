import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "panda-puck",
  name: "Panda Puck",
  tagline: "Air hockey, panda style.",
  description:
    "Slide your mallet across a glossy air-hockey table and smash the puck into the other goal. Bank it off the rails, defend your end, and be first to the target. Play Panda Bot, or face a friend on one device.",
  minPlayers: 1,
  maxPlayers: 2,
  modes: ["local", "bot"],
  category: "arcade",
  avgDurationMin: 4,
};

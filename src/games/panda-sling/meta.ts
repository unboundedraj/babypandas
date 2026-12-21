import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "panda-sling",
  name: "Panda Sling",
  tagline: "Knock their castle down first.",
  description: "A slingshot duel for two. Each side guards three pandas in a castle of bamboo, wood and stone. Take turns to pull back, let go and bring the other castle down.",
  minPlayers: 2,
  maxPlayers: 2,
  modes: ["local", "bot", "online"],
  category: "arcade",
  avgDurationMin: 5,
  featured: true,
};

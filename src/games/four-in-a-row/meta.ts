import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "four-in-a-row",
  name: "Four-in-a-Row",
  tagline: "Drop discs, connect four.",
  description: "Take turns dropping discs into a standing grid. The first to line up four of their colour in any direction wins.",
  minPlayers: 2,
  maxPlayers: 2,
  modes: ["local", "bot", "online"],
  category: "strategy",
  avgDurationMin: 8,
  featured: true,
};

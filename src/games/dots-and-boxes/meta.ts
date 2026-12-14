import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "dots-and-boxes",
  name: "Dots & Boxes",
  tagline: "Close a box, take another turn.",
  description: "Take turns joining two dots with a line. Draw the fourth side of a box to claim it and move again. Most boxes wins.",
  minPlayers: 2,
  maxPlayers: 4,
  modes: ["local", "bot", "online"],
  category: "strategy",
  avgDurationMin: 10,
  featured: true,
};

import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "sea-battle",
  name: "Sea Battle",
  tagline: "Hide your fleet, hunt theirs.",
  description: "Hide five ships on your grid, then take turns firing at your rival's. Sink all five of their ships before they sink yours.",
  minPlayers: 2,
  maxPlayers: 2,
  modes: ["local", "bot", "online"],
  category: "strategy",
  avgDurationMin: 15,
  featured: true,
};

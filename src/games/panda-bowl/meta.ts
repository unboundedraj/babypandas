import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "panda-bowl",
  name: "Panda Bowl",
  tagline: "Roll down the lane and knock the pandas over.",
  description: "Ten-pin bowling with little panda pins. Pick your spot, pull back, add a curve and roll. Ten frames, strikes and spares, up to 300. On your own or with up to four.",
  minPlayers: 1,
  maxPlayers: 4,
  modes: ["local", "bot", "online"],
  category: "arcade",
  avgDurationMin: 10,
  featured: true,
};

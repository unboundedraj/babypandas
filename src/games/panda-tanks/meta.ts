import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "panda-tanks",
  name: "Panda Tanks",
  tagline: "Bank your shots off the walls.",
  description:
    "Two little tanks with pandas at the controls face off in a walled bamboo courtyard. Shells bounce off the walls, so line up trick shots, dodge the rebounds and watch out for your own. Play side by side on one device, against Panda Bot, or online.",
  minPlayers: 2,
  maxPlayers: 2,
  modes: ["local", "bot", "online"],
  category: "arcade",
  avgDurationMin: 5,
};

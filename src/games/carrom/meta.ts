import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "carrom",
  name: "Carrom",
  tagline: "Flick the striker, cover the queen.",
  description: "The classic board of striker and carrom men. Pocket all nine of yours and cover the red queen, one against one or in two teams of two.",
  minPlayers: 2,
  maxPlayers: 4,
  playerCounts: [2, 4],
  variants: [
    { id: "board", name: "One Board", description: "Clear your nine men, with the queen covered, and you win." },
    { id: "points", name: "Points to 25", description: "Score over several boards: rival men left, plus 3 for the queen." },
  ],
  modes: ["local", "bot", "online"],
  category: "board",
  avgDurationMin: 15,
  featured: true,
};

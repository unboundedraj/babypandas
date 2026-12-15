import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "charades",
  name: "Dumb Charades",
  tagline: "Act out the film, no talking.",
  description:
    "Act out films for your team. On one phone it picks the film, runs the timer and keeps score; online, the actor's camera goes to everyone and teams guess in the chat.",
  minPlayers: 4,
  maxPlayers: 16,
  modes: ["local", "online"],
  category: "party",
  avgDurationMin: 20,
  featured: true,
};

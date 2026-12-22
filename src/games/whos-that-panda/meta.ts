import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "whos-that-panda",
  name: "Who's That Panda?",
  tagline: "Ask yes or no, and find their panda first.",
  description: "Each player secretly picks one of 24 pandas. Take turns asking yes or no questions, flip down the ones it can't be, and name your rival's panda first.",
  minPlayers: 2,
  maxPlayers: 2,
  modes: ["local", "bot", "online"],
  variants: [
    { id: "list", name: "Question List", description: "Pick a question from the list. The game answers for your rival and flips pandas down for you." },
    { id: "chat", name: "Ask Anything", description: "Type any yes or no question; your rival taps Yes or No. Not against the bot.", modes: ["local", "online"] },
  ],
  category: "classic",
  avgDurationMin: 8,
  featured: true,
};

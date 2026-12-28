import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "memory-match",
  name: "Memory Match",
  tagline: "Turn over two cards and find the pairs.",
  description:
    "A table of hand-painted cards, face down. Turn over two at a time: a pair is yours and you go again. Find the most pairs, or play on your own in as few turns as you can.",
  minPlayers: 1,
  maxPlayers: 4,
  variants: [
    { id: "classic", name: "24 Cards", description: "Twelve pairs in a 6 × 4 grid." },
    { id: "small", name: "16 Cards", description: "Eight pairs in a 4 × 4 grid. Quick." },
    { id: "large", name: "36 Cards", description: "Eighteen pairs in a 6 × 6 grid. For sharp memories." },
  ],
  modes: ["local", "bot", "online"],
  category: "classic",
  avgDurationMin: 6,
  featured: true,
};

import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "checkers",
  name: "Checkers",
  tagline: "Jump, capture, crown a king.",
  description:
    "The classic game on an 8×8 board. Move your pieces diagonally, jump over your rival's to capture them, and reach the far side to crown a king. Captures are compulsory, so plan your jumps.",
  minPlayers: 2,
  maxPlayers: 2,
  modes: ["local", "bot", "online"],
  category: "strategy",
  avgDurationMin: 15,
  featured: true,
};

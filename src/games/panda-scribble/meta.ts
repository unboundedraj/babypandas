import type { GameMeta } from "../types";

export const meta: GameMeta = {
  slug: "panda-scribble",
  name: "Panda Scribble",
  tagline: "Draw it, guess it, swap.",
  description:
    "Take turns drawing a word while your friend guesses. Pick one of three words, sketch it on the pad, and score when they get it, more the faster they do. Letters of the word appear as hints while the clock runs down. Play online on two devices, or pass one device back and forth.",
  minPlayers: 2,
  maxPlayers: 2,
  modes: ["local", "online"],
  category: "party",
  avgDurationMin: 10,
};

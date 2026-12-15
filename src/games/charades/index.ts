import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { CharadesPlay } from "./play";
import { CharadesSetup } from "./setup";
import { CharadesThumbnail } from "./thumbnail";

export const charades: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Split into 2 to 4 teams. Teams take turns; one player on the team acts.",
    "The actor holds the card to see a film, then taps Start Timer and acts it out without speaking.",
    "If the team guesses before time runs out, tap Guessed It for 1 point. Each turn has a set number of free skips.",
    "After the last round, the team with the most points wins. Tied teams share the win.",
    "Open Charades Signs for the usual gestures: words, syllables, sounds like and more.",
    "Online: each team sends an actor, the rival team picks the film, and everyone sees the actor's camera without sound. The actor's team guesses in the chat.",
  ],
  Setup: CharadesSetup,
  Play: CharadesPlay,
  Thumbnail: CharadesThumbnail,
};

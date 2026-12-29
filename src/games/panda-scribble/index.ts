import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { PandaScribblePlay } from "./play";
import { PandaScribbleSetup } from "./setup";
import { PandaScribbleThumbnail } from "./thumbnail";

export const pandaScribble: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Two players take turns. The drawer picks one of three words (easy, medium and hard in Mixed) and draws it.",
    "No letters or numbers in the drawing. Online, the drawer can't type the word in the chat.",
    "The other player guesses: online by typing in the chat (a near miss gets a private “close!”), on one device out loud while the drawer taps Got It.",
    "A right guess scores 50 to 300 for the guesser, more the faster it comes, and a share for the drawer. As time runs down, a letter or two of the word appear as hints.",
    "After every player has drawn the chosen number of rounds, the highest score wins.",
  ],
  Setup: PandaScribbleSetup,
  Play: PandaScribblePlay,
  Thumbnail: PandaScribbleThumbnail,
};

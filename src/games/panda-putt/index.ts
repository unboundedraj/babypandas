import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { PandaPuttPlay } from "./play";
import { PandaPuttSetup } from "./setup";
import { PandaPuttThumbnail } from "./thumbnail";

export const pandaPutt: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Nine holes, each with a par: the strokes a good round takes. Your score is the total strokes for all nine; fewer is better.",
    "Press anywhere on the green, pull back and let go to putt. The ball goes the opposite way to your pull; a longer pull hits it harder.",
    "Wooden rails and red drums bounce the ball. Sand slows it down; slopes push it the way the arrows drift.",
    "A ball in the water goes back to where you hit it from, with one stroke added.",
    "The ball drops if it reaches the cup slowly enough; too fast and it rolls over the edge.",
    "After nine strokes on one hole the ball is picked up and you move on.",
  ],
  Setup: PandaPuttSetup,
  Play: PandaPuttPlay,
  Thumbnail: PandaPuttThumbnail,
};

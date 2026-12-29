import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { PandaMazePlay } from "./play";
import { PandaMazeSetup } from "./setup";
import { PandaMazeThumbnail } from "./thumbnail";

export const pandaMaze: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Steer the panda round the garden with the arrow keys, W A S D, a swipe or the arrow buttons. A turn you ask for early waits for the next opening.",
    "Munch every bamboo shoot to clear the level. The next level is faster.",
    "Four critters hunt you, each its own way: the fox comes straight at you, the raccoon heads you off, the badger closes in from the other side, and the hedgehog only follows from a distance.",
    "Munch a paper lantern and the critters get scared for a few seconds: catch them for 200, 400, 800 and 1,600 points. They run home and come back.",
    "A peach appears under the den twice a level. The tunnel at the sides takes you across. Get caught three times and the game is over.",
  ],
  Setup: PandaMazeSetup,
  Play: PandaMazePlay,
  Thumbnail: PandaMazeThumbnail,
};

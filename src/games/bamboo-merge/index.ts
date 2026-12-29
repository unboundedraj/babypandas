import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { BambooMergePlay } from "./play";
import { BambooMergeSetup } from "./setup";
import { BambooMergeThumbnail } from "./thumbnail";

export const bambooMerge: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Slide all the tiles up, down, left or right. They move as far as they can.",
    "Two tiles of the same stage that meet merge into the next stage: seed, sprout, shoot, stalk, leaf, cane, grove, bao, red panda, baby panda, giant panda, and on to crowned pandas.",
    "Every slide adds a new seed (now and then a sprout) in an empty spot.",
    "Each merge scores points, doubling with every stage. Grow a giant panda to win, then keep going for a higher score.",
    "The game ends when the tray is full and nothing can merge. Undo takes back one slide.",
  ],
  Setup: BambooMergeSetup,
  Play: BambooMergePlay,
  Thumbnail: BambooMergeThumbnail,
};

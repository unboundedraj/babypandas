import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { PandaPushPlay } from "./play";
import { PandaPushSetup } from "./setup";
import { PandaPushThumbnail } from "./thumbnail";

export const pandaPush: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Move the panda around the garden. Walking into a basket pushes it one step, if the space beyond is free.",
    "The panda pushes one basket at a time and can never pull, so a basket pushed into a corner is stuck there. Undo takes back as many steps as you like.",
    "Put a basket on every lotus mat to solve the level.",
    "Each level has a par: the fewest moves it can be solved in. Solve it in par for three stars, within half as many again for two, any other way for one.",
    "Solving a level opens the next. There are seventeen.",
  ],
  Setup: PandaPushSetup,
  Play: PandaPushPlay,
  Thumbnail: PandaPushThumbnail,
};

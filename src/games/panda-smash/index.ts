import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { PandaSmashPlay } from "./play";
import { PandaSmashSetup } from "./setup";
import { PandaSmashThumbnail } from "./thumbnail";

export const pandaSmash: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Steer the bamboo paddle with the mouse, a finger or the arrow keys. Click, tap or press Space to launch the ball.",
    "Where the ball lands on the paddle sets its angle: near the ends sends it off sideways.",
    "Bricks are 50 points. Tough bricks take 2 or 3 hits; bamboo blocks never break. Clearing a level is worth 1,000 plus 200 for each life left.",
    "Some bricks drop gifts: wide paddle, three balls, slow ball, catch (the ball sticks until you launch it) and an extra life.",
    "Three lives. After level 15 the levels come round again, faster.",
  ],
  Setup: PandaSmashSetup,
  Play: PandaSmashPlay,
  Thumbnail: PandaSmashThumbnail,
};

import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { PandaFloatPlay } from "./play";
import { PandaFloatSetup } from "./setup";
import { PandaFloatThumbnail } from "./thumbnail";

export const pandaFloat: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "The panda floats up by itself. Steer left and right with the mouse, the arrow keys, or by dragging on a phone. The balloon swings after the panda on its string.",
    "Float through the gaps in bamboo walls (some slide) and keep clear of spinning pinwheels: they pop the balloon.",
    "Birds and acorns can be swatted away with the panda's free paw: click, tap or press Space. Each swat is 25 points; the paw needs a moment between swats.",
    "Grab the stars for 10 points each. Your score is the metres climbed plus your stars and swats.",
    "The climb gets faster and the gaps narrower the higher you go, and the sky turns from day to night.",
  ],
  Setup: PandaFloatSetup,
  Play: PandaFloatPlay,
  Thumbnail: PandaFloatThumbnail,
};

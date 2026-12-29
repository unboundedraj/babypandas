import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { PandaPuckPlay } from "./play";
import { PandaPuckSetup } from "./setup";
import { PandaPuckThumbnail } from "./thumbnail";

export const pandaPuck: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Move your mallet in your half of the table. It follows your finger or mouse, or the keys.",
    "Hit the puck into the other goal. The faster your mallet moves when it hits, the harder the shot.",
    "The puck bounces off the rails, so bank shots work. After a goal, the player who let it in serves.",
    "First to 5, 7 or 10 goals wins.",
    "Two players on one device: each player drags in their own half (on a keyboard, arrows for the bottom player and W A S D for the top).",
  ],
  Setup: PandaPuckSetup,
  Play: PandaPuckPlay,
  Thumbnail: PandaPuckThumbnail,
};

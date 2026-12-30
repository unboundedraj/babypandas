import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { BambooBlocksPlay } from "./play";
import { BambooBlocksSetup } from "./setup";
import { BambooBlocksThumbnail } from "./thumbnail";

export const bambooBlocks: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Shapes of four blocks fall into a well ten blocks wide. Move and turn each one before it lands; a shape locks a moment after it touches down.",
    "Fill a whole row to clear it. The rows above drop down.",
    "One row scores 100, two 300, three 500 and four at once 800, all times the level. Clearing rows on drop after drop adds a combo bonus.",
    "A T-shape turned into a tight gap is a T-spin and scores extra. Two big clears in a row (four rows or T-spins) score half as much again.",
    "Hold puts the falling shape aside for later, once per shape. The panel on the right shows the next five.",
    "Every ten rows the level goes up and shapes fall faster. The game ends when a new shape has no room.",
  ],
  Setup: BambooBlocksSetup,
  Play: BambooBlocksPlay,
  Thumbnail: BambooBlocksThumbnail,
};

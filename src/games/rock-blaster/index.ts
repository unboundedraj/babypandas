import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { RockBlasterPlay } from "./play";
import { RockBlasterSetup } from "./setup";
import { RockBlasterThumbnail } from "./thumbnail";

export const rockBlaster: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Turn, thrust and fire. Your ship keeps drifting, and everything wraps around the edges.",
    "Big rocks split in two, then in two again. Big rocks are 20 points, medium 50, small 100.",
    "Saucers fly through and shoot back: the big one is 200 points, the small sharp-shooter 1,000.",
    "Hyperspace drops you somewhere random when you're cornered. After a crash you come back with a short shield.",
    "Solo: three ships and a new one every 10,000 points. Online: 2–4 ships share the field, a rival is 300, and the most points when the clock runs out wins.",
  ],
  Setup: RockBlasterSetup,
  Play: RockBlasterPlay,
  Thumbnail: RockBlasterThumbnail,
};

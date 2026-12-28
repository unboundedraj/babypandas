import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { BambooNinjaPlay } from "./play";
import { BambooNinjaSetup } from "./setup";
import { BambooNinjaThumbnail } from "./thumbnail";

export const bambooNinja: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Fruit, bamboo and buns are tossed up from below. Swipe across them to slice: hold the mouse button and drag, or swipe a finger.",
    "Each slice scores a point (lychees and frost lotuses two). Slice three or more in one swipe for a combo bonus.",
    "A golden peach is worth 10 and doubles your points for a few seconds. A frost lotus slows everything down.",
    "Classic: let three fruit drop and the game ends, and cutting a firecracker ends it at once. Zen: ninety seconds, no firecrackers.",
  ],
  Setup: BambooNinjaSetup,
  Play: BambooNinjaPlay,
  Thumbnail: BambooNinjaThumbnail,
};

import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { BambooSweeperPlay } from "./play";
import { BambooSweeperSetup } from "./setup";
import { BambooSweeperThumbnail } from "./thumbnail";

export const bambooSweeper: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Dig a tile to open it. Your first dig is always safe and opens an area.",
    "A number tells how many mud pits touch that tile, including the corners. A tile with no number touches none, so the tiles around it open by themselves.",
    "Plant a marker where you think a pit is: right-click, long-press on a phone, or switch to Mark and tap.",
    "Click or tap a number whose markers are all placed to dig every other tile around it at once.",
    "Open every tile without a pit to clear the patch. Each level keeps its best time on this device.",
  ],
  Setup: BambooSweeperSetup,
  Play: BambooSweeperPlay,
  Thumbnail: BambooSweeperThumbnail,
};

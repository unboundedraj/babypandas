import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { PandaDashPlay } from "./play";
import { PandaDashSetup } from "./setup";
import { PandaDashThumbnail } from "./thumbnail";

export const pandaDash: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "The panda runs by itself, a little faster all the time. Jump with Space, ↑ or W, or tap the path; hold it down to jump higher.",
    "Jump over rocks, logs and bamboo stumps. Duck under low branches with ↓ or S, or swipe down. Ducking in the air drops you down fast.",
    "Crows fly in at three heights: jump the low ones, duck the middle ones, and keep running under the high ones.",
    "Grab steamed buns for 50 points. Your score grows with the distance run. Bump into anything and the run is over.",
  ],
  Setup: PandaDashSetup,
  Play: PandaDashPlay,
  Thumbnail: PandaDashThumbnail,
};

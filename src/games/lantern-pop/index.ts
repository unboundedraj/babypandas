import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { LanternPopPlay } from "./play";
import { LanternPopSetup } from "./setup";
import { LanternPopThumbnail } from "./thumbnail";

export const lanternPop: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Aim the launcher and fire a lantern. It bounces off the sides and sticks where it touches the cluster or the top.",
    "Three or more of one colour together pop (10 points each). Lanterns that no longer hang from the top drop for 20 each, more for big drops.",
    "You only get colours that are still in the cluster. Swap trades the loaded lantern for the next one.",
    "After a few shots without a pop, the whole cluster comes down a row. If a lantern crosses the line at the bottom, the night is over.",
    "Clear every lantern for a bonus and a new level with more rows and colours.",
  ],
  Setup: LanternPopSetup,
  Play: LanternPopPlay,
  Thumbnail: LanternPopThumbnail,
};

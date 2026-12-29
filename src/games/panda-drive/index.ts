import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { PandaDrivePlay } from "./play";
import { PandaDriveSetup } from "./setup";
import { PandaDriveThumbnail } from "./thumbnail";

export const pandaDrive: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Hold gas to drive forward and brake to slow down or back up. The hills get bigger the further you go.",
    "In the air, gas tips the buggy's nose up and brake tips it down, so you can land on both wheels.",
    "Fuel runs down all the time, faster with the gas held. Drive through a fuel can to fill up.",
    "Each metre is a point and each bamboo coin is 5.",
    "The run ends if the buggy lands on the panda's head, or if you run out of fuel and stop.",
  ],
  Setup: PandaDriveSetup,
  Play: PandaDrivePlay,
  Thumbnail: PandaDriveThumbnail,
};

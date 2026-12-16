import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { PandaTrainPlay } from "./play";
import { PandaTrainSetup } from "./setup";
import { PandaTrainThumbnail } from "./thumbnail";

export const pandaTrain: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Steer the leading panda with the arrow keys, WASD, a swipe on the field, or the arrow buttons on a phone. Quick turns are remembered, so you can make tight corners.",
    "Each bamboo shoot is 10 points and adds a baby panda to the end of the train. The train speeds up a little as it grows.",
    "Every fifth shoot brings a bonus for a short time: golden bamboo (50 points and two pandas) or a bao bun (20 points, and the train slows down for a while).",
    "Every 8 shoots, more rocks appear in the meadow.",
    "The run ends if the leader hits the fence, a rock or the train. Pick Chill, Normal or Fast; each speed keeps its own best score.",
  ],
  Setup: PandaTrainSetup,
  Play: PandaTrainPlay,
  Thumbnail: PandaTrainThumbnail,
};

import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { PandaCrossingPlay } from "./play";
import { PandaCrossingSetup } from "./setup";
import { PandaCrossingThumbnail } from "./thumbnail";

export const pandaCrossing: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Hop one tile at a time: forward, back, left or right. Bamboo clumps and rocks block the way.",
    "Roads: don't get in the way of the rickshaws, cars, vans and buses.",
    "Rivers: hop onto logs and lily pads; they carry you along. Land in the water, or ride off the edge, and you're out.",
    "Railway lines: a red light flashes before a train comes through, fast.",
    "The view keeps creeping forward, faster the further you get. Fall behind it and a hawk snatches you. Score a point for each new row and 5 for each bamboo shoot.",
  ],
  Setup: PandaCrossingSetup,
  Play: PandaCrossingPlay,
  Thumbnail: PandaCrossingThumbnail,
};

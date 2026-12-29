import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { DumplingDropPlay } from "./play";
import { DumplingDropSetup } from "./setup";
import { DumplingDropThumbnail } from "./thumbnail";

export const dumplingDrop: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Aim along the top of the steamer and drop the dim sum held in the chopsticks. Only the five smallest kinds come from the chopsticks.",
    "Two of the same kind that touch merge into the next kind up: pea, edamame, sesame ball, shumai, har gow, soup dumpling, bao bun, lotus bun, custard tart, mooncake, panda bun.",
    "Each merge scores more the bigger the result. Two panda buns that touch clear away for a 500 point bonus.",
    "Pieces roll, stack and push each other around, so think about where they'll end up.",
    "If the pile stays above the red string for two seconds, the steamer is full and the round ends.",
  ],
  Setup: DumplingDropSetup,
  Play: DumplingDropPlay,
  Thumbnail: DumplingDropThumbnail,
};

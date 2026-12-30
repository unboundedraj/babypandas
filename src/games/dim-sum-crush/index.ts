import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { DimSumCrushPlay } from "./play";
import { DimSumCrushSetup } from "./setup";
import { DimSumCrushThumbnail } from "./thumbnail";

export const dimSumCrush: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Swap two neighbouring pieces to line up three or more of the same dim sum. A swap that makes no line springs back.",
    "Cleared pieces score points; the pieces above fall and new ones drop in. Chains from falling pieces score more.",
    "Four in a row makes a striped piece that clears its whole row or column when matched.",
    "An L or T shape makes a firecracker that clears the pieces around it.",
    "Five in a row makes a rainbow mooncake: swap it with any piece to clear every piece of that kind.",
    "Each level gives you a number of moves. Reach the target score for one star, one and a half times it for two, twice it for three. A star opens the next level.",
  ],
  Setup: DimSumCrushSetup,
  Play: DimSumCrushPlay,
  Thumbnail: DimSumCrushThumbnail,
};

import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { BambooDefensePlay } from "./play";
import { BambooDefenseSetup } from "./setup";
import { BambooDefenseThumbnail } from "./thumbnail";

export const bambooDefense: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Pests walk along the path toward the bamboo grove. Each one that gets there costs lives (a boar two, the badger boss five). Lose all twenty and the grove falls.",
    "Build towers on the grass beside the path (not on the path, rocks or ponds). Bamboo archers shoot one pest quickly; firecracker mortars blast groups but can't hit crows; frost lanterns slow everything nearby; thunder gongs send lightning from pest to pest.",
    "Every pest stopped pays coins, and each cleared wave pays a bonus. Spend them on new towers or upgrades (two per tower). Selling a tower gives back most of what it cost.",
    "Send each wave when you are ready. Pests get tougher every wave; badger bosses come on waves 10 and 15.",
    "Survive fifteen waves to save the grove. Two lives lost or fewer earns three stars, ten or fewer two, otherwise one. Saving a map opens the next.",
  ],
  Setup: BambooDefenseSetup,
  Play: BambooDefensePlay,
  Thumbnail: BambooDefenseThumbnail,
};

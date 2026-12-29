import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { PandaRaidPlay } from "./play";
import { PandaRaidSetup } from "./setup";
import { PandaRaidThumbnail } from "./thumbnail";

export const pandaRaid: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Pick a troop and tap the field outside the red area to drop it. Hold and drag to drop several. Troops choose their own targets.",
    "Warriors fight up close; archers shoot from range; big pandas go for the defences and soak up shots; firecrackers run at walls and blow them open.",
    "Cannons, archer towers and mortars shoot back. Troops walk round walls when that's quicker, and break through when it isn't.",
    "Stars: one for 50% destruction, one for flattening the town hall, one for 100%.",
    "The battle ends after 2:30, when your army is gone, or when you end it. A star opens the next of the twelve forts.",
  ],
  Setup: PandaRaidSetup,
  Play: PandaRaidPlay,
  Thumbnail: PandaRaidThumbnail,
};

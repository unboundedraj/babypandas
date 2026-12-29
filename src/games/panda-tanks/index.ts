import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { PandaTanksPlay } from "./play";
import { PandaTanksSetup } from "./setup";
import { PandaTanksThumbnail } from "./thumbnail";

export const pandaTanks: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Drive and turn your tank, and fire. Up to five of your shells can be flying at once.",
    "Shells bounce off the walls and fade after a few seconds, so you can hit a tank around a corner. Your own shells can hit you too.",
    "Two shells that meet cancel out.",
    "A hit wins the round; both tanks then start again in the next courtyard. If both are hit at once, nobody scores.",
    "First to the target (3, 5 or 7 hits) wins the match. On one keyboard: W A S D and Space for one player, the arrow keys and Enter for the other.",
  ],
  Setup: PandaTanksSetup,
  Play: PandaTanksPlay,
  Thumbnail: PandaTanksThumbnail,
};

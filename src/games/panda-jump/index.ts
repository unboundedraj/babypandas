import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { PandaJumpPlay } from "./play";
import { PandaJumpSetup } from "./setup";
import { PandaJumpThumbnail } from "./thumbnail";

export const pandaJump: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "The panda jumps by itself every time it lands on a bamboo pole. Steer left and right with the mouse, the arrow keys or A and D, or by dragging on a phone. Off one side, back on the other.",
    "Dry, cracked poles break after one bounce. Little clouds hold you once, then fade away. Rope-tied poles slide from side to side.",
    "A leaf spring sends you far up, and a bamboo-copter flies you up for a few seconds.",
    "Grab steamed buns for 25 points. Land on a hornet from above for 50; touch one any other way and it stings, and down you go.",
    "Your score is the metres climbed plus your bonus points. Fall off the bottom and the run is over.",
  ],
  Setup: PandaJumpSetup,
  Play: PandaJumpPlay,
  Thumbnail: PandaJumpThumbnail,
};

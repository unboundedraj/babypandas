import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { BambooRallyPlay } from "./play";
import { BambooRallySetup } from "./setup";
import { BambooRallyThumbnail } from "./thumbnail";

export const bambooRally: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Your kart speeds up on its own. Steer with ← → (or A D, or the buttons on a phone) and brake with ↓ (or S).",
    "Grass slows you right down; stay on the track.",
    "Drive over a boost pad for a burst of speed.",
    "Hold drift (Space or Shift) while turning at speed. The longer the drift, the bigger the turbo when you let go.",
    "Three laps against three panda racers. Each of the three tracks keeps your best time.",
  ],
  Setup: BambooRallySetup,
  Play: BambooRallyPlay,
  Thumbnail: BambooRallyThumbnail,
};

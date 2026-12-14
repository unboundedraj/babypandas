import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { JigsawPlay } from "./play";
import { JigsawSetup } from "./setup";
import { JigsawThumbnail } from "./thumbnail";

export const jigsaw: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Pick one of the built-in pictures or upload your own photo.",
    "Choose 12, 35, 63 or 108 pieces. The pieces start around the box.",
    "Drag each piece into the box. Near its right spot, it snaps in and locks.",
    "Hold Peek to see the whole picture. The clock stops when the last piece is in.",
    "With friends: Together shares one board; Race gives everyone the same puzzle, and the fastest finisher wins.",
  ],
  Setup: JigsawSetup,
  Play: JigsawPlay,
  Thumbnail: JigsawThumbnail,
};

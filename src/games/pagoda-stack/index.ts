import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { PagodaStackPlay } from "./play";
import { PagodaStackSetup } from "./setup";
import { PagodaStackThumbnail } from "./thumbnail";

export const pagodaStack: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Each new storey slides back and forth above the tower, from alternating sides.",
    "Drop it with a tap, a click, Space or Enter. Only the part over the storey below stays; the overhang breaks off, so the tower gets narrower.",
    "Land within a few pixels for a perfect drop: it snaps into place at full width. Three perfects in a row make the tower a little wider again.",
    "The storeys slide faster as the tower grows, and the sky turns from day to sunset to night.",
    "Miss the tower completely and it's done. Each storey is a point; your best is kept on this device.",
  ],
  Setup: PagodaStackSetup,
  Play: PagodaStackPlay,
  Thumbnail: PagodaStackThumbnail,
};

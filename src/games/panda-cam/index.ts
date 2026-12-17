import type { CustomGameDefinition } from "../types";
import { meta } from "./meta";
import { PandaCamPlay } from "./play";
import { PandaCamSetup } from "./setup";
import { PandaCamThumbnail } from "./thumbnail";

export const pandaCam: CustomGameDefinition = {
  kind: "custom",
  meta,
  rules: [
    "Press Turn On Camera and allow the camera when your browser asks. Nothing is uploaded: the picture is processed on your device.",
    "Pick a filter. Panda ears, eye patches and the rest follow your face as you move, for up to four faces at once.",
    "Pick a colour: Natural, Black & White, Warm, Bamboo or Blossom.",
    "Choose Photo or Clip, then press the big button. Clips stop by themselves after 10 seconds. The timer gives you 3 seconds to get ready.",
    "Open a shot to download, share or delete it. Shots stay in this tab only, so download the ones you want to keep.",
  ],
  Setup: PandaCamSetup,
  Play: PandaCamPlay,
  Thumbnail: PandaCamThumbnail,
};

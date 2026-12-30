"use client";

import { useRouter } from "next/navigation";
import { SoloSetup } from "@/components/game/arcade-ui";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";
import { parTotal } from "./engine";

export function PandaPuttSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const best = useLocalStore(settings.bestTimes)[meta.slug];
  return (
    <SoloSetup
      best={best !== undefined ? `${best} strokes (par ${parTotal()})` : null}
      bestLabel="Your best round on this device"
      controls={[
        { title: "On a computer", text: "Press anywhere on the green, pull back and let go; the further you pull, the harder. Or ← → to aim, ↑ ↓ for power and Space to putt." },
        { title: "On a phone", text: "Press anywhere, pull back away from where you want the ball to go, and let go." },
      ]}
      playLabel="Play Panda Putt"
      onPlay={() => router.push(`/play/${meta.slug}`)}
    />
  );
}

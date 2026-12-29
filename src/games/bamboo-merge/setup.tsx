"use client";

import { useRouter } from "next/navigation";
import { SoloSetup } from "@/components/game/arcade-ui";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";

export function BambooMergeSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const best = useLocalStore(settings.bestScores)[meta.slug] ?? 0;
  return (
    <SoloSetup
      best={best > 0 ? best.toLocaleString("en-US") : null}
      controls={[
        { title: "On a computer", text: "Arrow keys or W A S D slide every tile at once." },
        { title: "On a phone", text: "Swipe on the tray. Undo takes back your last slide." },
      ]}
      playLabel="Play Bamboo Merge"
      onPlay={() => router.push(`/play/${meta.slug}`)}
    />
  );
}

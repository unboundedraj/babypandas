"use client";

import { useRouter } from "next/navigation";
import { SoloSetup } from "@/components/game/arcade-ui";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";

export function BambooBlocksSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const best = useLocalStore(settings.bestScores)[meta.slug] ?? 0;
  return (
    <SoloSetup
      best={best > 0 ? `${best.toLocaleString("en-US")} points` : null}
      controls={[
        { title: "On a computer", text: "← → move, ↑ or X turns, Z turns back, ↓ drops faster, Space drops, C holds a shape for later." },
        { title: "On a phone", text: "Drag on the well to move, tap to turn, flick down to drop, or use the buttons under it." },
      ]}
      playLabel="Play Bamboo Blocks"
      onPlay={() => router.push(`/play/${meta.slug}`)}
    />
  );
}

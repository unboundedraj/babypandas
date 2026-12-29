"use client";

import { useRouter } from "next/navigation";
import { SoloSetup } from "@/components/game/arcade-ui";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";

export function DumplingDropSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const best = useLocalStore(settings.bestScores)[meta.slug] ?? 0;
  return (
    <SoloSetup
      best={best > 0 ? best.toLocaleString("en-US") : null}
      controls={[
        { title: "On a computer", text: "Move the mouse or hold ← → to aim; click, Space or ↓ drops." },
        { title: "On a phone", text: "Drag along the steamer to aim and lift your finger to drop." },
      ]}
      playLabel="Play Dumpling Drop"
      onPlay={() => router.push(`/play/${meta.slug}`)}
    />
  );
}

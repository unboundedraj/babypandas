"use client";

import { useRouter } from "next/navigation";
import { SoloSetup } from "@/components/game/arcade-ui";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";

export function LanternPopSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const best = useLocalStore(settings.bestScores)[meta.slug] ?? 0;
  return (
    <SoloSetup
      best={best > 0 ? best.toLocaleString("en-US") : null}
      controls={[
        { title: "On a computer", text: "Aim with the mouse or ← →; click, Space or ↑ fires; X swaps the next lantern in." },
        { title: "On a phone", text: "Drag on the field to aim and lift your finger to fire. Swap is below the field." },
      ]}
      playLabel="Play Lantern Pop"
      onPlay={() => router.push(`/play/${meta.slug}`)}
    />
  );
}

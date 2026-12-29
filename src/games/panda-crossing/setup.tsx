"use client";

import { useRouter } from "next/navigation";
import { SoloSetup } from "@/components/game/arcade-ui";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";

export function PandaCrossingSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const best = useLocalStore(settings.bestScores)[meta.slug] ?? 0;
  return (
    <SoloSetup
      best={best > 0 ? String(best) : null}
      controls={[
        { title: "On a computer", text: "Arrow keys or W A S D hop one tile; Space hops forward." },
        { title: "On a phone", text: "Tap to hop forward, swipe to hop any way, or use the arrow pad." },
      ]}
      playLabel="Play Panda Crossing"
      onPlay={() => router.push(`/play/${meta.slug}`)}
    />
  );
}

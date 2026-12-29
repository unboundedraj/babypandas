"use client";

import { useRouter } from "next/navigation";
import { SoloSetup } from "@/components/game/arcade-ui";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";

export function PagodaStackSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const best = useLocalStore(settings.bestScores)[meta.slug] ?? 0;
  return (
    <SoloSetup
      best={best > 0 ? `${best} storeys` : null}
      controls={[
        { title: "On a computer", text: "Space, Enter or a click drops the sliding storey." },
        { title: "On a phone", text: "Tap anywhere on the tower to drop it." },
      ]}
      playLabel="Play Pagoda Stack"
      onPlay={() => router.push(`/play/${meta.slug}`)}
    />
  );
}

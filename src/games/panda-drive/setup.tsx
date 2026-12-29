"use client";

import { useRouter } from "next/navigation";
import { SoloSetup } from "@/components/game/arcade-ui";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";

export function PandaDriveSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const best = useLocalStore(settings.bestScores)[meta.slug] ?? 0;
  return (
    <SoloSetup
      best={best > 0 ? best.toLocaleString("en-US") : null}
      controls={[
        { title: "On a computer", text: "Hold → or D for gas and ← or A to brake. In the air, gas tips the nose up and brake tips it down." },
        { title: "On a phone", text: "Hold the Gas and Brake pedals, or press the right and left halves of the hills." },
      ]}
      playLabel="Play Panda Drive"
      onPlay={() => router.push(`/play/${meta.slug}`)}
    />
  );
}

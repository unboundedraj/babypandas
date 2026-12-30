"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";
import { MAPS, WAVES } from "./engine";
import { Stars, starKey } from "./play";

/** Three maps, each opened by saving the grove on the one before. */
export function BambooDefenseSetup({ meta }: { meta: GameMeta }) {
  const best = useLocalStore(settings.bestScores);
  const stars = (m: number) => best[starKey(m)] ?? 0;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Hold off {WAVES} waves on a map to save its grove. Lose no more than two lives for three stars. Saving a map opens the next.
      </p>
      <ul className="grid gap-2 sm:grid-cols-3">
        {MAPS.map((m, i) => {
          const open = i === 0 || stars(i - 1) > 0;
          return (
            <li key={m.name}>
              {open ? (
                <Link
                  href={`/play/${meta.slug}?map=${i + 1}`}
                  className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border border-border bg-card p-3 text-center shadow-clay outline-none transition-transform duration-150 hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/50"
                  aria-label={`${m.name}, ${stars(i)} of 3 stars`}
                >
                  <span className="text-xs font-bold text-muted-foreground">Map {i + 1}</span>
                  <span className="font-black">{m.name}</span>
                  <Stars n={stars(i)} className="text-lg" />
                </Link>
              ) : (
                <div className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-border p-3 text-center text-muted-foreground" aria-label={`${m.name}, locked`}>
                  <Lock className="size-4" aria-hidden="true" />
                  <span className="text-sm font-bold">{m.name}</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

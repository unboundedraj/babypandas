"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import type { GameMeta } from "../types";
import { LEVEL_COUNT, armyFor } from "./engine";
import { Stars, starKey } from "./play";

/** The campaign: twelve forts, each opened by a star on the one before. */
export function PandaRaidSetup({ meta }: { meta: GameMeta }) {
  const best = useLocalStore(settings.bestScores);
  const stars = (l: number) => best[starKey(l)] ?? 0;
  const total = Array.from({ length: LEVEL_COUNT }, (_, i) => stars(i + 1)).reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Stars won: <strong className="text-foreground tabular-nums">{total}</strong> of {LEVEL_COUNT * 3}. Win a star on a fort to open the next.
      </p>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {Array.from({ length: LEVEL_COUNT }, (_, i) => {
          const level = i + 1;
          const open = level === 1 || stars(level - 1) > 0;
          const army = armyFor(level);
          const n = army.warrior + army.archer + army.giant + army.firecracker;
          return (
            <li key={level}>
              {open ? (
                <Link
                  href={`/play/${meta.slug}?level=${level}`}
                  className={cn("flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border border-border bg-card p-2 text-center shadow-clay outline-none transition-transform duration-150 hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/50")}
                  aria-label={`Fort ${level}, ${stars(level)} of 3 stars`}
                >
                  <span className="font-black">Fort {level}</span>
                  <Stars n={stars(level)} className="text-lg" />
                  <span className="text-xs text-muted-foreground">{n} troops</span>
                </Link>
              ) : (
                <div className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-border p-2 text-center text-muted-foreground" aria-label={`Fort ${level}, locked`}>
                  <Lock className="size-4" aria-hidden="true" />
                  <span className="text-sm font-bold">Fort {level}</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

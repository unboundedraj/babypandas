"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";
import { LEVELS, starsFor } from "./engine";
import { Stars, bestKey } from "./play";

/** Seventeen gardens, each opened by solving the one before. */
export function PandaPushSetup({ meta }: { meta: GameMeta }) {
  const best = useLocalStore(settings.bestTimes);
  const moves = (l: number) => best[bestKey(l)];
  const stars = (l: number) => (moves(l) === undefined ? 0 : starsFor(l, moves(l)!));
  const total = LEVELS.reduce((a, _, i) => a + stars(i + 1), 0);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Stars won: <strong className="tabular-nums text-foreground">{total}</strong> of {LEVELS.length * 3}. Solve a level to open the next; solve it in par moves for three stars.
      </p>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {LEVELS.map((lv, i) => {
          const level = i + 1;
          const open = level === 1 || moves(level - 1) !== undefined;
          return (
            <li key={level}>
              {open ? (
                <Link
                  href={`/play/${meta.slug}?level=${level}`}
                  className="flex min-h-24 flex-col items-center justify-center gap-0.5 rounded-2xl border border-border bg-card p-2 text-center shadow-clay outline-none transition-transform duration-150 hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/50"
                  aria-label={`Level ${level}, ${lv.name}, ${stars(level)} of 3 stars`}
                >
                  <span className="text-xs font-bold text-muted-foreground">Level {level}</span>
                  <span className="font-black leading-tight">{lv.name}</span>
                  <Stars n={stars(level)} className="text-lg" />
                  <span className="text-xs text-muted-foreground">{moves(level) !== undefined ? `Best ${moves(level)} · par ${lv.par}` : `Par ${lv.par}`}</span>
                </Link>
              ) : (
                <div className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-border p-2 text-center text-muted-foreground" aria-label={`Level ${level}, locked`}>
                  <Lock className="size-4" aria-hidden="true" />
                  <span className="text-sm font-bold">Level {level}</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

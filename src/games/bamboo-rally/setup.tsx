"use client";

import Link from "next/link";
import { Trophy } from "lucide-react";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";
import { TRACKS, pathOf } from "./engine";
import { bestKey, raceClock } from "./play";

function TrackShape({ index }: { index: number }) {
  const p = pathOf(TRACKS[index]);
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (let i = 0; i < p.x.length; i++) {
    x0 = Math.min(x0, p.x[i]);
    y0 = Math.min(y0, p.y[i]);
    x1 = Math.max(x1, p.x[i]);
    y1 = Math.max(y1, p.y[i]);
  }
  const d = Array.from({ length: Math.ceil(p.x.length / 4) }, (_, k) => `${k ? "L" : "M"}${(p.x[k * 4] - x0).toFixed(0)} ${(p.y[k * 4] - y0).toFixed(0)}`).join(" ") + " Z";
  return (
    <svg viewBox={`-120 -120 ${x1 - x0 + 240} ${y1 - y0 + 240}`} className="h-20 w-full" aria-hidden="true">
      <path d={d} strokeWidth="110" strokeLinejoin="round" className="fill-none stroke-[var(--br-asphalt)]" />
      <path d={d} strokeWidth="14" strokeDasharray="60 60" className="fill-none stroke-[var(--br-line)]" />
    </svg>
  );
}

/** Pick a track; each keeps its best time on this device. */
export function BambooRallySetup({ meta }: { meta: GameMeta }) {
  const times = useLocalStore(settings.bestTimes);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Pick a track. Three laps against three panda racers.</p>
      <ul className="grid gap-3 sm:grid-cols-3">
        {TRACKS.map((t, i) => (
          <li key={t.id}>
            <Link href={`/play/${meta.slug}?track=${i}`} className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-3 shadow-clay outline-none transition-transform duration-150 hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/50">
              <div className="rounded-xl bg-[var(--br-grass)] p-1">
                <TrackShape index={i} />
              </div>
              <span className="font-black">{t.name}</span>
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Trophy className="size-4 text-highlight" aria-hidden="true" />
                {times[bestKey(t.id)] ? raceClock(times[bestKey(t.id)] / 1000) : "No time yet"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

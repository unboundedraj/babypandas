"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";
import { LEVELS, LEVEL_LABEL, LEVEL_SIZE, type Level } from "./engine";
import { bestKey, clock } from "./play";

const segment =
  "inline-flex h-11 items-center justify-center rounded-full px-2 text-sm font-bold text-muted-foreground transition-[color,background-color,box-shadow] duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:bg-card aria-checked:text-foreground aria-checked:shadow-clay";

export function BambooSweeperSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const times = useLocalStore(settings.bestTimes);
  const [level, setLevel] = useState<Level>("easy");
  const size = LEVEL_SIZE[level];
  const best = times[bestKey(level)];
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        router.push(`/play/${meta.slug}?level=${level}`);
      }}
      className="space-y-6"
    >
      <fieldset>
        <legend className="mb-2 text-sm font-bold">Level</legend>
        <div role="radiogroup" aria-label="Level" className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
          {LEVELS.map((l) => (
            <button key={l} type="button" role="radio" aria-checked={level === l} onClick={() => setLevel(l)} className={segment}>
              {LEVEL_LABEL[l]}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {size.w} × {size.h} tiles with {size.pits} mud pits{level === "hard" ? " (upright on phones)" : ""}.
        </p>
      </fieldset>
      <p className="flex items-center gap-2 rounded-2xl bg-muted px-4 py-3 text-sm">
        <Trophy className="size-4 text-highlight" aria-hidden="true" />
        {best ? (
          <span>
            Your best at {LEVEL_LABEL[level]}: <strong className="tabular-nums">{clock(best)}</strong>
          </span>
        ) : (
          <span>No best time at {LEVEL_LABEL[level]} on this device yet.</span>
        )}
      </p>
      <Button type="submit" size="lg" className="w-full sm:w-auto">
        Play Bamboo Sweeper
        <ArrowRight aria-hidden="true" />
      </Button>
    </form>
  );
}

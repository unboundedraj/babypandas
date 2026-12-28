"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";
import type { Style } from "./engine";
import { STYLES, STYLE_LABEL, bestKey } from "./play";

const styleText: Record<Style, string> = {
  classic: "Three lives: every fruit you let drop costs one. Cut a firecracker and it's over.",
  zen: "Ninety seconds, no firecrackers, no lives. Just slice.",
};

const segment =
  "inline-flex h-11 items-center justify-center rounded-full px-2 text-sm font-bold text-muted-foreground transition-[color,background-color,box-shadow] duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:bg-card aria-checked:text-foreground aria-checked:shadow-clay";

export function BambooNinjaSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const bests = useLocalStore(settings.bestScores);
  const [style, setStyle] = useState<Style>("classic");
  const best = bests[bestKey(style)] ?? 0;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        router.push(`/play/${meta.slug}?style=${style}`);
      }}
      className="space-y-6"
    >
      <fieldset>
        <legend className="mb-2 text-sm font-bold">Way to play</legend>
        <div role="radiogroup" aria-label="Way to play" className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
          {STYLES.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={style === s} onClick={() => setStyle(s)} className={segment}>
              {STYLE_LABEL[s]}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{styleText[style]}</p>
      </fieldset>
      <p className="flex items-center gap-2 rounded-2xl bg-muted px-4 py-3 text-sm">
        <Trophy className="size-4 text-highlight" aria-hidden="true" />
        {best > 0 ? (
          <span>
            Your best at {STYLE_LABEL[style]}: <strong className="tabular-nums">{best.toLocaleString("en-US")}</strong>
          </span>
        ) : (
          <span>No best score at {STYLE_LABEL[style]} on this device yet.</span>
        )}
      </p>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div className="rounded-2xl bg-muted px-4 py-3">
          <dt className="font-bold">On a computer</dt>
          <dd className="text-muted-foreground">Hold the mouse button down and swipe across the fruit.</dd>
        </div>
        <div className="rounded-2xl bg-muted px-4 py-3">
          <dt className="font-bold">On a phone</dt>
          <dd className="text-muted-foreground">Swipe a finger across the fruit.</dd>
        </div>
      </dl>
      <Button type="submit" size="lg" className="w-full sm:w-auto">
        Play Bamboo Ninja
        <ArrowRight aria-hidden="true" />
      </Button>
    </form>
  );
}

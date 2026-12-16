"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";
import { SPEEDS, SPEED_LABEL, type Speed } from "./engine";
import { bestKey } from "./play";

const speedText: Record<Speed, string> = {
  chill: "A gentle roll. Good for learning the turns.",
  normal: "The classic pace. It speeds up as the train grows.",
  fast: "Quick from the start. For sharp reflexes.",
};

const segment =
  "inline-flex h-11 items-center justify-center rounded-full px-2 text-sm font-bold text-muted-foreground transition-[color,background-color,box-shadow] duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:bg-card aria-checked:text-foreground aria-checked:shadow-clay";

export function PandaTrainSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const bests = useLocalStore(settings.bestScores);
  const [speed, setSpeed] = useState<Speed>("normal");
  const best = bests[bestKey(speed)] ?? 0;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        router.push(`/play/${meta.slug}?speed=${speed}`);
      }}
      className="space-y-6"
    >
      <fieldset>
        <legend className="mb-2 text-sm font-bold">Speed</legend>
        <div
          role="radiogroup"
          aria-label="Speed"
          className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1"
        >
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={speed === s}
              onClick={() => setSpeed(s)}
              className={segment}
            >
              {SPEED_LABEL[s]}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{speedText[speed]}</p>
      </fieldset>
      <p className="flex items-center gap-2 rounded-2xl bg-muted px-4 py-3 text-sm">
        <Trophy className="size-4 text-highlight" aria-hidden="true" />
        {best > 0 ? (
          <span>
            Your best at {SPEED_LABEL[speed]}:{" "}
            <strong className="tabular-nums">
              {best.toLocaleString("en-US")}
            </strong>
          </span>
        ) : (
          <span>No best score at {SPEED_LABEL[speed]} on this device yet.</span>
        )}
      </p>
      <Button type="submit" size="lg" className="w-full sm:w-auto">
        Play Panda Train
        <ArrowRight aria-hidden="true" />
      </Button>
    </form>
  );
}

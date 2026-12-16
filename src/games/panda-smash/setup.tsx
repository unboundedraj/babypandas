"use client";

import { useRouter } from "next/navigation";
import { ArrowRight, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";
import { POWER_LOOK } from "./render";

const powers = Object.values(POWER_LOOK);

export function PandaSmashSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const best = useLocalStore(settings.bestScores)[meta.slug] ?? 0;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        router.push(`/play/${meta.slug}`);
      }}
      className="space-y-6"
    >
      <p className="flex items-center gap-2 rounded-2xl bg-muted px-4 py-3 text-sm">
        <Trophy className="size-4 text-highlight" aria-hidden="true" />
        {best > 0 ? (
          <span>
            Your best on this device:{" "}
            <strong className="tabular-nums">
              {best.toLocaleString("en-US")}
            </strong>
          </span>
        ) : (
          <span>No best score yet on this device.</span>
        )}
      </p>
      <div>
        <p className="mb-2 text-sm font-bold">Gifts to catch</p>
        <ul className="flex flex-wrap gap-2">
          {powers.map((p) => (
            <li
              key={p.label}
              className="inline-flex items-center gap-2 rounded-full bg-muted py-1 pr-3 pl-1 text-sm"
            >
              <span
                className="flex size-7 items-center justify-center rounded-full bg-foreground text-sm font-black text-background"
                aria-hidden="true"
              >
                {p.glyph}
              </span>
              {p.label}
            </li>
          ))}
        </ul>
      </div>
      <Button type="submit" size="lg" className="w-full sm:w-auto">
        Play Panda Smash
        <ArrowRight aria-hidden="true" />
      </Button>
    </form>
  );
}

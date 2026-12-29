"use client";

import { useRouter } from "next/navigation";
import { ArrowRight, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";

export function PandaDashSetup({ meta }: { meta: GameMeta }) {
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
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div className="rounded-2xl bg-muted px-4 py-3">
          <dt className="font-bold">On a computer</dt>
          <dd className="text-muted-foreground">
            Space, ↑ or W to jump (hold it to jump higher). ↓ or S to duck.
          </dd>
        </div>
        <div className="rounded-2xl bg-muted px-4 py-3">
          <dt className="font-bold">On a phone</dt>
          <dd className="text-muted-foreground">
            Tap the path to jump, swipe down to duck, or use the Jump and Duck buttons.
          </dd>
        </div>
      </dl>
      <Button type="submit" size="lg" className="w-full sm:w-auto">
        Play Panda Dash
        <ArrowRight aria-hidden="true" />
      </Button>
    </form>
  );
}

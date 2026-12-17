"use client";

import { useRouter } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { GameMeta } from "../types";

export function PandaCamSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        router.push(`/play/${meta.slug}`);
      }}
      className="space-y-6"
    >
      <p className="flex items-start gap-2 rounded-2xl bg-muted px-4 py-3 text-sm">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <span>
          Panda Cam asks to use your camera. The picture is processed on this
          device and never uploaded; photos and clips stay in the tab until you
          download them.
        </span>
      </p>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div className="rounded-2xl bg-muted px-4 py-3">
          <dt className="font-bold">Filters</dt>
          <dd className="text-muted-foreground">
            Panda, Panda Shades, Bamboo Crown, Sleepy Panda and Hearts, plus
            colour tints such as Black &amp; White.
          </dd>
        </div>
        <div className="rounded-2xl bg-muted px-4 py-3">
          <dt className="font-bold">Capture</dt>
          <dd className="text-muted-foreground">
            Photos or clips up to 10 seconds, with an optional 3-second timer.
          </dd>
        </div>
      </dl>
      <Button type="submit" size="lg" className="w-full sm:w-auto">
        Open Panda Cam
        <ArrowRight aria-hidden="true" />
      </Button>
    </form>
  );
}

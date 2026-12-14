import { ModeIcon } from "@/components/game/mode-icon";
import type { GameMode } from "@/games/types";
import { cn } from "@/lib/utils";
import { Section } from "./section";

const tile = "flex flex-col gap-4 rounded-3xl border border-border bg-card p-6 shadow-clay";

function ModeChip({ mode, tint }: { mode: GameMode; tint: string }) {
  return (
    <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-2xl", tint)}>
      <ModeIcon mode={mode} className="size-6" />
    </span>
  );
}

/** One phone handed from Player 1 to Player 2. */
function PassAndPlayArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 180" className={className} aria-hidden="true" fill="none" strokeLinecap="round">
      <circle cx="48" cy="112" r="30" className="fill-player-1/15" />
      <circle cx="48" cy="102" r="10" className="fill-player-1" />
      <path d="M30 132a18 14 0 0 1 36 0" className="fill-player-1" />
      <circle cx="272" cy="112" r="30" className="fill-player-2/15" />
      <circle cx="272" cy="102" r="10" className="fill-player-2" />
      <path d="M254 132a18 14 0 0 1 36 0" className="fill-player-2" />
      <path d="M88 64c40-48 104-48 144 0" className="stroke-foreground/30" strokeWidth={4} strokeDasharray="2 10" />
      <path d="m222 50 11 15-18 3" className="stroke-foreground/30" strokeWidth={4} strokeLinejoin="round" />
      <rect x="122" y="52" width="76" height="120" rx="18" className="fill-card stroke-foreground/70" strokeWidth={5} />
      <path d="M150 74v76M170 74v76M134 100h52M134 124h52" className="stroke-foreground/20" strokeWidth={3} />
      <path d="m137 79 8 8m0-8-8 8M155 103l8 8m0-8-8 8" className="stroke-player-1" strokeWidth={4} />
      <circle cx="180" cy="83" r="5" className="stroke-player-2" strokeWidth={3.5} />
      <circle cx="141" cy="137" r="5" className="stroke-player-2" strokeWidth={3.5} />
    </svg>
  );
}

export function WaysToPlay() {
  return (
    <Section id="ways-to-play" title="Ways to play" lead="Each game supports pass and play first. Bots and online rooms follow, game by game.">
      <ul className="grid gap-4 md:grid-cols-3 md:grid-rows-2 lg:gap-5">
        <li className={cn(tile, "md:col-span-2 md:row-span-2 md:justify-between md:p-8")}>
          <div className="space-y-4">
            <ModeChip mode="local" tint="bg-player-1/15 text-player-1" />
            <h3 className="font-heading text-2xl leading-tight font-extrabold sm:text-3xl">Pass and play</h3>
            <p className="max-w-md text-muted-foreground sm:text-lg">
              Everyone shares one phone, tablet or laptop and hands it over each turn. The screen always shows whose
              move it is.
            </p>
          </div>
          <div className="flex justify-center rounded-2xl bg-secondary/60 p-4 dark:bg-secondary/40">
            <PassAndPlayArt className="h-36 w-auto sm:h-44" />
          </div>
        </li>
        <li className={tile}>
          <ModeChip mode="bot" tint="bg-player-2/15 text-player-2" />
          <h3 className="font-heading text-xl leading-tight font-extrabold">Play the computer</h3>
          <p className="text-muted-foreground">Practise alone against a bot set to Easy, Medium or Hard.</p>
        </li>
        <li className={tile}>
          <div className="flex items-start justify-between gap-3">
            <ModeChip mode="online" tint="bg-player-3/15 text-player-3" />
            <span className="rounded-full bg-highlight-soft px-2.5 py-1 text-xs font-bold text-highlight-soft-foreground">
              Coming soon
            </span>
          </div>
          <h3 className="font-heading text-xl leading-tight font-extrabold">Online rooms</h3>
          <p className="text-muted-foreground">Share a room code or link, and each friend plays from their own device.</p>
        </li>
      </ul>
    </Section>
  );
}

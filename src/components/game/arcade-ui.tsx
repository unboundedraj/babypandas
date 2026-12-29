"use client";

import Link from "next/link";
import { ArrowLeft, Pause, Play, RotateCcw, Trophy } from "lucide-react";
import { FullscreenButton, type useFullscreen } from "@/components/game/fullscreen";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Shared pieces for the solo arcade games: header, stats, overlays and the result panel. */

export type ArcadePhase = "menu" | "playing" | "paused" | "over";

export function Stat({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="flex flex-col items-start">
      <span className="bp-pixel text-[10px] text-muted-foreground">{label}</span>
      <span className={cn("font-black tabular-nums", big ? "text-2xl" : "text-lg")}>{value}</span>
    </div>
  );
}

export function Overlay({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/70 p-6 text-center backdrop-blur-[3px]", className)}>{children}</div>;
}

export function ArcadeHeader({
  slug,
  name,
  phase,
  onTogglePause,
  fs,
  children,
}: {
  slug: string;
  name: string;
  phase: ArcadePhase;
  onTogglePause?: () => void;
  fs?: Omit<ReturnType<typeof useFullscreen>, "ref">;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <Link
        href={`/games/${slug}`}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {name}
      </Link>
      <div className="flex items-center gap-4">
        {children}
        {onTogglePause && (phase === "playing" || phase === "paused") && (
          <Button variant="outline" size="icon-lg" onClick={onTogglePause} aria-label={phase === "paused" ? "Resume" : "Pause"}>
            {phase === "paused" ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          </Button>
        )}
        {fs && <FullscreenButton fs={fs} />}
      </div>
    </div>
  );
}

export function MenuOverlay({ title, text, onStart, startLabel = "Start Game" }: { title: string; text: string; onStart: () => void; startLabel?: string }) {
  return (
    <Overlay>
      <h1 className="bp-display text-5xl sm:text-6xl">{title}</h1>
      <p className="max-w-sm text-sm text-muted-foreground sm:text-base">{text}</p>
      <Button size="lg" onClick={onStart} autoFocus>
        <Play aria-hidden="true" />
        {startLabel}
      </Button>
    </Overlay>
  );
}

export function PausedOverlay({ onResume }: { onResume: () => void }) {
  return (
    <Overlay>
      <p className="bp-pixel text-sm text-muted-foreground">Paused</p>
      <Button size="lg" onClick={onResume} autoFocus>
        <Play aria-hidden="true" />
        Resume
      </Button>
    </Overlay>
  );
}

export function ResultOverlay({
  slug,
  why,
  value,
  isBest,
  bestText,
  onAgain,
  extra,
}: {
  slug: string;
  why: string;
  value: string;
  isBest: boolean;
  bestText: string;
  onAgain: () => void;
  extra?: React.ReactNode;
}) {
  return (
    <Overlay>
      <p className="bp-pixel text-sm text-muted-foreground">{why}</p>
      <p className="bp-display text-6xl tabular-nums">{value}</p>
      {isBest ? (
        <p className="inline-flex items-center gap-1.5 rounded-full bg-highlight px-3 py-1 text-sm font-bold text-highlight-foreground">
          <Trophy className="size-4" aria-hidden="true" />
          New best on this device
        </p>
      ) : (
        <p className="text-muted-foreground">{bestText}</p>
      )}
      {extra}
      <div className="flex flex-wrap justify-center gap-2">
        <Button size="lg" onClick={onAgain} autoFocus>
          <RotateCcw aria-hidden="true" />
          Play Again
        </Button>
        <Link href={`/games/${slug}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
          Back to Game
        </Link>
      </div>
    </Overlay>
  );
}

/** The setup page of a solo arcade game: best score and how to play, then Play. */
export function SoloSetup({ best, bestLabel = "Your best on this device", controls, playLabel, onPlay }: { best: string | null; bestLabel?: string; controls: { title: string; text: string }[]; playLabel: string; onPlay: () => void }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onPlay();
      }}
      className="space-y-6"
    >
      <p className="flex items-center gap-2 rounded-2xl bg-muted px-4 py-3 text-sm">
        <Trophy className="size-4 text-highlight" aria-hidden="true" />
        {best ? (
          <span>
            {bestLabel}: <strong className="tabular-nums">{best}</strong>
          </span>
        ) : (
          <span>No best score yet on this device.</span>
        )}
      </p>
      <dl className={cn("grid gap-2 text-sm", controls.length > 1 && "sm:grid-cols-2")}>
        {controls.map((c) => (
          <div key={c.title} className="rounded-2xl bg-muted px-4 py-3">
            <dt className="font-bold">{c.title}</dt>
            <dd className="text-muted-foreground">{c.text}</dd>
          </div>
        ))}
      </dl>
      <Button type="submit" size="lg" className="w-full sm:w-auto">
        {playLabel}
      </Button>
    </form>
  );
}

/** Saves a solo game record (shape shared by the arcade games). */
export function soloRecord(slug: string, name: string, startedAt: number, variant: string, moves?: number) {
  return {
    slug,
    mode: "solo" as const,
    playedAt: Date.now(),
    players: [{ name }],
    me: 0,
    result: { status: "win" as const, winners: [0] },
    durationMs: Date.now() - startedAt,
    variant,
    ...(moves !== undefined ? { moves } : {}),
  };
}

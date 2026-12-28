import Link from "next/link";
import { Clock, Flame, Users } from "lucide-react";
import type { CatalogEntry } from "@/games/catalog";
import { durationLabel, modeLabels, playerCountLabel } from "@/games/labels";
import { playsLabel } from "@/lib/plays";
import { cn } from "@/lib/utils";
import { ModeIcon } from "./mode-icon";

export function GameCard({ entry, className, headingLevel = 3, plays }: { entry: CatalogEntry; className?: string; headingLevel?: 2 | 3; plays?: number }) {
  const { meta, status, Thumbnail } = entry;
  const available = status === "available";
  const Heading = `h${headingLevel}` as const;
  const titleId = `game-${meta.slug}`;

  const body = (
    <>
      <div className="relative flex h-40 items-center justify-center overflow-hidden bg-secondary/60 sm:h-44 dark:bg-secondary/40">
        {Thumbnail ? (
          <Thumbnail className="h-28 w-auto transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] group-hover/card:scale-[1.03] sm:h-32" />
        ) : (
          <span aria-hidden="true" className="font-heading text-5xl font-black text-foreground/20">
            {meta.name.charAt(0)}
          </span>
        )}
        {available && plays !== undefined && plays > 0 && (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-card/90 px-2.5 py-1 text-xs font-bold tabular-nums shadow-clay">
            <Flame className="size-3.5 text-highlight" aria-hidden="true" />
            {playsLabel(plays)}
          </span>
        )}
        {!available && (
          <span className="absolute top-3 right-3 rounded-full bg-highlight-soft px-2.5 py-1 text-xs font-bold text-highlight-soft-foreground">
            Coming soon
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="space-y-1">
          <Heading id={titleId} className="font-heading text-lg leading-tight font-extrabold">
            {meta.name}
          </Heading>
          <p className="text-sm text-muted-foreground">{meta.tagline}</p>
        </div>
        <ul className="mt-auto flex flex-wrap gap-1.5 text-xs font-bold text-secondary-foreground" aria-label="Game details">
          <li className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1">
            <Users className="size-3.5" aria-hidden="true" />
            {playerCountLabel(meta)}
          </li>
          <li className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 tabular-nums">
            <Clock className="size-3.5" aria-hidden="true" />
            {durationLabel(meta.avgDurationMin)}
          </li>
          {meta.modes.map((mode) => (
            <li key={mode} className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1">
              <ModeIcon mode={mode} className="size-3.5" />
              {modeLabels[mode]}
            </li>
          ))}
        </ul>
      </div>
    </>
  );

  const base =
    "group/card flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-card text-card-foreground shadow-clay";

  if (!available) {
    return (
      <article aria-labelledby={titleId} className={cn(base, className)}>
        {body}
      </article>
    );
  }

  return (
    <Link
      href={`/games/${meta.slug}`}
      aria-labelledby={titleId}
      className={cn(
        base,
        "outline-none transition-[transform,box-shadow,border-color] duration-200 ease-[cubic-bezier(.2,.8,.2,1)] hover:-translate-y-0.5 hover:border-foreground/20 hover:shadow-clay-lift focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:hover:translate-y-0",
        className,
      )}
    >
      {body}
    </Link>
  );
}

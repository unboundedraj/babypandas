"use client";

import Link from "next/link";
import { motion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";
import { ArrowRight, Clock, Users } from "lucide-react";
import { ModeIcon } from "@/components/game/mode-icon";
import { buttonVariants } from "@/components/ui/button";
import { featuredEntries, type CatalogEntry } from "@/games/catalog";
import { durationLabel, modeLabels, playerCountLabel } from "@/games/labels";
import { cn } from "@/lib/utils";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";

const TINTS = ["bg-player-1/14", "bg-player-2/14", "bg-player-3/16", "bg-player-4/16", "bg-secondary"];

function BigCard({ entry, index, className }: { entry: CatalogEntry; index: number; className?: string }) {
  const { meta, status, Thumbnail } = entry;
  const available = status === "available";
  const body = (
    <>
      <div className={cn("relative flex h-56 items-center justify-center overflow-hidden rounded-[1.6rem] sm:h-64", TINTS[index % TINTS.length])}>
        {Thumbnail && <Thumbnail className="h-36 w-auto transition-transform duration-500 group-hover/card:scale-[1.04] sm:h-40" />}
        <span className="bp-pixel absolute top-4 left-4 text-[0.65rem] text-foreground/60">{String(index + 1).padStart(2, "0")}</span>
        {!available && (
          <span className="absolute top-3 right-3 rounded-full bg-highlight-soft px-2.5 py-1 text-xs font-bold text-highlight-soft-foreground">Coming soon</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 px-2 pt-5 pb-2">
        <h3 className="bp-display text-4xl sm:text-5xl">{meta.name}</h3>
        <p className="text-muted-foreground">{meta.tagline}</p>
        <ul className="mt-auto flex flex-wrap gap-1.5 text-xs font-bold text-secondary-foreground" aria-label="Game details">
          <li className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1">
            <Users className="size-3.5" aria-hidden="true" />
            {playerCountLabel(meta)}
          </li>
          <li className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 tabular-nums">
            <Clock className="size-3.5" aria-hidden="true" />
            {durationLabel(meta.avgDurationMin)}
          </li>
          {meta.modes.map((m) => (
            <li key={m} className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1">
              <ModeIcon mode={m} className="size-3.5" />
              {modeLabels[m]}
            </li>
          ))}
        </ul>
        {available && (
          <span className="bp-pixel inline-flex items-center gap-1.5 pt-1 text-xs text-primary">
            Play now <ArrowRight className="size-3.5 transition-transform duration-150 group-hover/card:translate-x-[3px]" aria-hidden="true" />
          </span>
        )}
      </div>
    </>
  );
  const base = "group/card flex h-full w-[min(84vw,22rem)] shrink-0 flex-col rounded-[2rem] border border-border bg-card p-3 text-card-foreground shadow-clay-lift";
  return available ? (
    <Link href={`/games/${meta.slug}`} className={cn(base, "outline-none focus-visible:ring-3 focus-visible:ring-ring/50", className)}>
      {body}
    </Link>
  ) : (
    <article className={cn(base, className)}>{body}</article>
  );
}

function CoverflowCard({ entry, index, count, progress }: { entry: CatalogEntry; index: number; count: number; progress: MotionValue<number> }) {
  const offset = useTransform(progress, (p) => index - p * (count - 1));
  const x = useTransform(offset, (d) => `${d * 62}%`);
  const rotateY = useTransform(offset, (d) => Math.max(-58, Math.min(58, -d * 34)));
  const z = useTransform(offset, (d) => -Math.abs(d) * 170);
  const scale = useTransform(offset, (d) => 1 - Math.min(Math.abs(d), 2.5) * 0.06);
  const opacity = useTransform(offset, (d) => 1 - Math.max(0, Math.abs(d) - 1.6) * 0.9);
  const zIndex = useTransform(offset, (d) => 100 - Math.round(Math.abs(d) * 10));
  return (
    <motion.div style={{ x, rotateY, z, scale, opacity, zIndex }} className="absolute top-0 left-1/2 -ml-[11rem] h-full [transform-style:preserve-3d]">
      <BigCard entry={entry} index={index} />
    </motion.div>
  );
}

function Heading() {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-2">
        <p className="bp-pixel text-xs text-muted-foreground">Now and next</p>
        <h2 id="featured-title" className="bp-display text-5xl sm:text-7xl">
          Featured games
        </h2>
      </div>
      <Link href="/games" className={cn(buttonVariants({ variant: "outline" }), "group/arrow h-11 self-start sm:self-auto")}>
        See All Games
        <ArrowRight className="transition-transform duration-150 group-hover/arrow:translate-x-[3px]" aria-hidden="true" />
      </Link>
    </div>
  );
}

export function FeaturedCoverflow() {
  const entries = featuredEntries();
  const ref = useRef<HTMLElement>(null);
  const reduce = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const bar = useTransform(scrollYProgress, [0, 1], ["0%", "100%"]);

  // Phones, tablets and reduced motion: a plain swipe row.
  const row = (
    <ul className={cn("-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-6 [scrollbar-width:none]", !reduce && "lg:hidden")}>
      {entries.map((e, i) => (
        <li key={e.meta.slug} className="snap-center">
          <BigCard entry={e} index={i} />
        </li>
      ))}
    </ul>
  );

  return (
    <section id="featured" ref={ref} aria-labelledby="featured-title" className={cn("relative overflow-x-clip", !reduce && "lg:h-[300vh]")}>
      <div className={cn("mx-auto w-full max-w-6xl px-4 py-20 sm:px-6", !reduce && "lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col lg:py-0 lg:pt-24 lg:pb-10")}>
        <Heading />
        <div className="mt-10 lg:min-h-0 lg:flex-1">
          {row}
          {!reduce && (
            <div className="relative hidden h-full [perspective:1600px] lg:block">
              <ul className="relative h-full max-h-[34rem] [transform-style:preserve-3d]">
                {entries.map((e, i) => (
                  <li key={e.meta.slug}>
                    <CoverflowCard entry={e} index={i} count={entries.length} progress={scrollYProgress} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        {!reduce && (
          <div className="mx-auto mt-6 hidden h-1 w-48 overflow-hidden rounded-full bg-muted lg:block" aria-hidden="true">
            <motion.div style={{ width: bar }} className="h-full rounded-full bg-primary" />
          </div>
        )}
      </div>
    </section>
  );
}

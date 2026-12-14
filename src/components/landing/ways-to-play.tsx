"use client";

import { motion } from "motion/react";
import { ModeIcon } from "@/components/game/mode-icon";
import type { GameMode } from "@/games/types";
import { cn } from "@/lib/utils";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";

type Pill = { label: string; x: number; y: number; r: number; tone: "ink" | "blue" | "pink" | "mint" | "amber" | "light" };

const tones: Record<Pill["tone"], string> = {
  ink: "bg-foreground text-background",
  blue: "bg-player-1 text-white dark:text-[oklch(0.17_0.02_265)]",
  pink: "bg-player-2 text-white dark:text-[oklch(0.17_0.02_265)]",
  mint: "bg-player-3 text-white dark:text-[oklch(0.17_0.02_265)]",
  amber: "bg-player-4 text-white dark:text-[oklch(0.17_0.02_265)]",
  light: "bg-card text-foreground border border-border",
};

const WAYS: { mode: GameMode; title: string; text: string; soon?: boolean; pills: Pill[] }[] = [
  {
    mode: "local",
    title: "Pass and play",
    text: "Everyone shares one phone, tablet or laptop and hands it over each turn. The screen always shows whose move it is.",
    pills: [
      { label: "One device", x: 4, y: 0, r: -4, tone: "blue" },
      { label: "2 to 4 players", x: 46, y: 0, r: 6, tone: "ink" },
      { label: "Hand it over", x: 14, y: 40, r: 14, tone: "light" },
      { label: "Same sofa", x: 52, y: 42, r: -18, tone: "mint" },
      { label: "No accounts", x: 26, y: 82, r: -8, tone: "pink" },
    ],
  },
  {
    mode: "bot",
    title: "Play the computer",
    text: "Practise alone against Panda Bot. Easy makes mistakes, Medium mixes it up, Hard plays perfectly.",
    pills: [
      { label: "Easy", x: 6, y: 0, r: 8, tone: "mint" },
      { label: "Medium", x: 32, y: 0, r: -6, tone: "amber" },
      { label: "Hard", x: 64, y: 2, r: 12, tone: "ink" },
      { label: "Instant rematch", x: 10, y: 42, r: -14, tone: "light" },
      { label: "Solo practice", x: 44, y: 76, r: 10, tone: "pink" },
    ],
  },
  {
    mode: "online",
    title: "Online rooms",
    text: "Share a room code or link, and each friend plays from their own device. Live now for the Jigsaw Puzzle.",
    pills: [
      { label: "Room codes", x: 8, y: 0, r: -10, tone: "ink" },
      { label: "Share a link", x: 48, y: 4, r: 8, tone: "blue" },
      { label: "Any device", x: 20, y: 44, r: 16, tone: "light" },
      { label: "Together or Race", x: 34, y: 80, r: -6, tone: "pink" },
    ],
  },
];

function PillPile({ pills, delay }: { pills: Pill[]; delay: number }) {
  const reduce = usePrefersReducedMotion();
  return (
    <div className="relative mt-auto h-36" aria-hidden="true">
      {pills.map((p, i) => (
        <motion.span
          key={p.label}
          initial={reduce ? false : { y: -260, rotate: p.r * 3, opacity: 0 }}
          whileInView={{ y: 0, rotate: p.r, opacity: 1 }}
          viewport={{ once: true, amount: 0.6 }}
          transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 170, damping: 13, mass: 0.9, delay: delay + i * 0.09 }}
          className={cn("bp-pixel absolute rounded-full px-4 py-2.5 text-[0.7rem] whitespace-nowrap shadow-clay", tones[p.tone])}
          style={{ left: `${p.x}%`, bottom: `${p.y}px` }}
        >
          {p.label}
        </motion.span>
      ))}
    </div>
  );
}

export function WaysToPlay() {
  return (
    <section id="ways-to-play" aria-labelledby="ways-title" className="py-20 sm:py-28">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="mb-10 space-y-2">
          <p className="bp-pixel text-xs text-muted-foreground">Three ways in</p>
          <h2 id="ways-title" className="bp-display text-5xl sm:text-7xl">
            Ways to play
          </h2>
        </div>
        <ul className="grid gap-4 md:grid-cols-3 lg:gap-5">
          {WAYS.map((w, i) => (
            <li key={w.mode} className="flex min-h-[26rem] flex-col gap-4 overflow-hidden rounded-[2rem] border border-border bg-card p-6 shadow-clay">
              <div className="flex items-start justify-between gap-3">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
                  <ModeIcon mode={w.mode} className="size-6" />
                </span>
                {w.soon && <span className="rounded-full bg-highlight-soft px-2.5 py-1 text-xs font-bold text-highlight-soft-foreground">Coming soon</span>}
              </div>
              <h3 className="bp-display text-4xl">{w.title}</h3>
              <p className="text-muted-foreground">{w.text}</p>
              <PillPile pills={w.pills} delay={i * 0.15} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

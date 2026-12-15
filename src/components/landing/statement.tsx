"use client";

import { motion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";
import { cn } from "@/lib/utils";
import { PixelDissolve } from "./pixel-dissolve";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";

const LINES = [
  { text: "Pass the phone.", range: [0.12, 0.3] },
  { text: "Beat the bot.", range: [0.27, 0.45] },
  { text: "Bring your friends.", range: [0.42, 0.6], accent: true },
] as const;

const FACTS = ["1 to 16 players", "Plays in any browser", "No signup needed"];

/** One line that wipes from pixel type into serif type as the section scrolls. */
function Line({ text, range, accent, progress }: { text: string; range: readonly [number, number]; accent?: boolean; progress: MotionValue<number> }) {
  const reveal = useTransform(progress, [...range], [0, 100]);
  const serifClip = useTransform(reveal, (r) => `inset(-20% ${100 - r}% -20% 0)`);
  const pixelClip = useTransform(reveal, (r) => `inset(-20% 0 -20% ${r}%)`);
  return (
    <span className="grid place-items-center">
      <motion.span style={{ clipPath: pixelClip }} className="bp-pixel col-start-1 row-start-1 text-[clamp(1.1rem,3.6vw,2.6rem)] leading-tight" aria-hidden="true">
        {text}
      </motion.span>
      <motion.span
        style={{ clipPath: serifClip }}
        className={cn("bp-display col-start-1 row-start-1 text-[clamp(2.6rem,8vw,7.5rem)]", accent && "text-primary dark:text-[oklch(0.53_0.2_260)]")}
      >
        {text}
      </motion.span>
    </span>
  );
}

export function Statement() {
  const ref = useRef<HTMLElement>(null);
  const reduce = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const exit = useTransform(scrollYProgress, [0.8, 0.99], [0, 1]);
  const factsOpacity = useTransform(scrollYProgress, [0.02, 0.12], [0, 1]);

  if (reduce) {
    return (
      <section ref={ref} aria-labelledby="statement" className="bg-foreground px-4 py-24 text-center text-background">
        <h2 id="statement" className="bp-display text-[clamp(2.6rem,8vw,7.5rem)]">
          {LINES.map((l) => (
            <span key={l.text} className={cn("block", "accent" in l && "text-primary dark:text-[oklch(0.53_0.2_260)]")}>
              {l.text}
            </span>
          ))}
        </h2>
      </section>
    );
  }

  return (
    <section ref={ref} aria-labelledby="statement" className="relative h-[260vh] bg-foreground text-background">
      <div className="sticky top-0 flex h-svh flex-col items-center justify-center overflow-hidden px-4">
        <motion.ul style={{ opacity: factsOpacity }} className="bp-pixel absolute inset-x-0 top-24 mx-auto flex max-w-6xl flex-wrap justify-between gap-x-6 gap-y-2 px-4 text-[0.7rem] text-background/70 sm:px-6 sm:text-xs" aria-label="Quick facts">
          {FACTS.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </motion.ul>
        <h2 id="statement" className="flex flex-col items-center gap-1 text-center">
          <span className="sr-only">Pass the phone. Beat the bot. Bring your friends.</span>
          <span aria-hidden="true" className="flex flex-col items-center gap-1">
            {LINES.map((l) => (
              <Line key={l.text} text={l.text} range={l.range} accent={"accent" in l} progress={scrollYProgress} />
            ))}
          </span>
        </h2>
        <PixelDissolve progress={exit} colorVar="--background" />
      </div>
    </section>
  );
}

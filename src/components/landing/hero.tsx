"use client";

import Link from "next/link";
import { motion, useScroll, useTransform } from "motion/react";
import { useEffect, useRef } from "react";
import { ArrowDown, ArrowRight } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { cn } from "@/lib/utils";
import { HeroPanda } from "./hero-panda";

function HangoutPill() {
  return (
    <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3.5 py-1.5 text-sm font-bold shadow-clay backdrop-blur">
      <span aria-hidden="true" className="flex gap-0.5">
        <span className="size-2 rounded-full bg-player-1" />
        <span className="size-2 rounded-full bg-player-2" />
        <span className="size-2 rounded-full bg-player-3" />
        <span className="size-2 rounded-full bg-player-4" />
      </span>
      Your online free gaming hangout zone
    </p>
  );
}

/** Giant "baby 🐼 pandas" wordmark, sized so the line fills the width (about 6.5em wide). */
function GiantMark({ markRef }: { markRef: React.RefObject<HTMLDivElement | null> }) {
  return (
    <div
      ref={markRef}
      aria-hidden="true"
      translate="no"
      className="flex items-center justify-center font-heading leading-[0.8] font-black tracking-[-0.05em] select-none"
      style={{ fontSize: "calc((min(100vw, 100rem) - 2rem) / 6.5)" }}
    >
      <span>baby</span>
      <HeroPanda className="mx-[0.04em] -mt-[0.16em] w-[0.95em] shrink-0" />
      <span className="text-primary">pandas</span>
    </div>
  );
}

export function Hero() {
  const sectionRef = useRef<HTMLElement>(null);
  const markRef = useRef<HTMLDivElement>(null);
  const reduce = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end start"] });
  const opacity = useTransform(scrollYProgress, [0, 0.7], [1, 0]);
  const y = useTransform(scrollYProgress, [0, 1], [0, -90]);
  const scale = useTransform(scrollYProgress, [0, 1], [1, 0.94]);

  // Hide the header wordmark while the giant one is on screen.
  useEffect(() => {
    const el = markRef.current;
    if (!el) return;
    const root = document.documentElement;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio > 0.2) root.dataset.heroMark = "";
        else delete root.dataset.heroMark;
      },
      { threshold: [0, 0.2, 0.5] },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      delete root.dataset.heroMark;
    };
  }, []);

  return (
    <section ref={sectionRef} aria-labelledby="hero-title" className="relative flex min-h-[calc(100svh-4rem)] flex-col justify-center overflow-x-clip py-12">
      <motion.div style={reduce ? undefined : { opacity, y, scale }} className="flex flex-col items-center px-4">
        <HangoutPill />
        <div className="mt-3 w-full max-w-[100rem]">
          <GiantMark markRef={markRef} />
        </div>
        <div className="mt-6 flex flex-col items-center gap-5 text-center sm:mt-10">
          <h1 id="hero-title" className="bp-display max-w-4xl text-[clamp(2.1rem,5vw,3.6rem)] text-balance">
            Play with friends in seconds. <em className="text-primary">No signup.</em>
          </h1>
          <p className="max-w-xl text-base text-muted-foreground sm:text-lg">
            Free board and party games for 2 to 4 players. Pass one device around or play against the computer.
          </p>
          <div className="flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
            <Link href="/games" className={cn(buttonVariants({ size: "lg" }), "group/arrow w-full sm:w-auto")}>
              Play Now
              <ArrowRight className="transition-transform duration-150 group-hover/arrow:translate-x-[3px]" aria-hidden="true" />
            </Link>
            <div className="flex w-full gap-2 sm:w-auto" role="group" aria-labelledby="room-code-label">
              <label id="room-code-label" htmlFor="room-code" className="sr-only">
                Room code
              </label>
              <Input
                id="room-code"
                name="room-code"
                placeholder="Room code…"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                disabled
                aria-describedby="room-code-note"
                className="h-12 min-w-0 flex-1 rounded-full bg-card/80 px-4 font-mono sm:w-36"
              />
              <Button variant="secondary" disabled size="lg">
                Join Room
              </Button>
            </div>
          </div>
          <p id="room-code-note" className="bp-pixel text-[0.65rem] text-muted-foreground">
            Online rooms coming soon
          </p>
        </div>
      </motion.div>
      <a
        href="#how-it-works"
        className="bp-pixel mx-auto mt-10 inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        See how it works
        <ArrowDown className="size-3.5" aria-hidden="true" />
      </a>
    </section>
  );
}

"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { motion, useInView, useScroll, useTransform, type MotionValue } from "motion/react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { ArrowDown, ArrowRight, Gamepad2, Share2, UserRoundPen } from "lucide-react";
import { HeroBoard } from "@/components/landing/hero-board";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { HeroPanda } from "./hero-panda";
import { PixelDissolve } from "./pixel-dissolve";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";

const SceneCanvas = dynamic(() => import("./scene-canvas"), { ssr: false });

let webglCache: boolean | null = null;
function hasWebGL() {
  if (webglCache === null) {
    try {
      const canvas = document.createElement("canvas");
      webglCache = Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
    } catch {
      webglCache = false;
    }
  }
  return webglCache;
}
const noSubscribe = () => () => {};

const STEPS = [
  {
    Icon: Gamepad2,
    title: "Pick a game",
    text: "Each game shows how many can play and how long a round takes.",
    range: [0.17, 0.21, 0.33, 0.37],
  },
  {
    Icon: UserRoundPen,
    title: "Add your names",
    text: "Type a name for each player. This device remembers them for next time.",
    range: [0.38, 0.42, 0.53, 0.57],
  },
  {
    Icon: Share2,
    title: "Play on one device or share a link",
    text: "Pass the phone between turns or play the computer. Room links for friends elsewhere are coming soon.",
    range: [0.58, 0.62, 0.8, 0.84],
  },
] as const;

/** Giant "baby 🐼 pandas" wordmark. Sized so the line fills the width (about 6.5em wide). */
function GiantMark({ markRef }: { markRef: React.RefObject<HTMLDivElement | null> }) {
  return (
    <div ref={markRef} aria-hidden="true" translate="no" className="flex items-center justify-center font-heading leading-[0.8] font-black tracking-[-0.05em] select-none" style={{ fontSize: "calc((min(100vw, 100rem) - 2rem) / 6.5)" }}>
      <span>baby</span>
      <HeroPanda className="mx-[0.04em] -mt-[0.16em] w-[0.95em] shrink-0" />
      <span className="text-primary">pandas</span>
    </div>
  );
}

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

function HeroCopy() {
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <h1 id="hero-title" className="bp-display max-w-4xl text-[clamp(2.1rem,5vw,3.6rem)] text-balance">
        Play with friends in seconds. <em className="text-primary">No signup.</em>
      </h1>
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
        Free games for 2 to 4 players · Online rooms coming soon
      </p>
    </div>
  );
}

function StepCard({ step, index, className, style }: { step: (typeof STEPS)[number]; index: number; className?: string; style?: React.ComponentProps<typeof motion.div>["style"] }) {
  const { Icon } = step;
  return (
    <motion.div style={style} className={cn("rounded-[2rem] border border-border bg-card/90 p-6 shadow-clay-lift backdrop-blur-md", className)}>
      <div className="mb-3 flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/12 text-primary">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <span className="bp-pixel text-xs text-muted-foreground">Step {index + 1} of 3</span>
      </div>
      <h3 className="bp-display mb-2 text-3xl sm:text-4xl">{step.title}</h3>
      <p className="text-muted-foreground">{step.text}</p>
    </motion.div>
  );
}

function AnimatedStep({ step, index, progress }: { step: (typeof STEPS)[number]; index: number; progress: MotionValue<number> }) {
  const opacity = useTransform(progress, [...step.range], [0, 1, 1, 0]);
  const y = useTransform(progress, [...step.range], [40, 0, 0, -40]);
  const side = index === 1 ? "md:right-[6vw]" : "md:left-[6vw]";
  return (
    <StepCard
      step={step}
      index={index}
      style={{ opacity, y }}
      className={cn("absolute inset-x-4 bottom-6 z-10 md:inset-x-auto md:top-1/2 md:bottom-auto md:w-[26rem] md:-translate-y-1/2", side)}
    />
  );
}

export function PlayScene() {
  const sectionRef = useRef<HTMLElement>(null);
  const markRef = useRef<HTMLDivElement>(null);
  const reduce = usePrefersReducedMotion();
  const webgl = useSyncExternalStore(noSubscribe, hasWebGL, () => true);
  const active = useInView(sectionRef, { margin: "200px 0px" });
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] });
  const heroOpacity = useTransform(scrollYProgress, [0, 0.09], [1, 0]);
  const heroY = useTransform(scrollYProgress, [0, 0.12], [0, -120]);
  const heroScale = useTransform(scrollYProgress, [0, 0.12], [1, 0.92]);
  const hintOpacity = useTransform(scrollYProgress, [0, 0.04], [1, 0]);
  const dissolve = useTransform(scrollYProgress, [0.86, 0.995], [0, 1]);

  // Hide the header wordmark while the giant one is on screen.
  useEffect(() => {
    const el = markRef.current;
    if (!el) return;
    const root = document.documentElement;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && entry.intersectionRatio > 0.2) root.dataset.heroMark = "";
      else delete root.dataset.heroMark;
    }, { threshold: [0, 0.2, 0.5] });
    io.observe(el);
    return () => {
      io.disconnect();
      delete root.dataset.heroMark;
    };
  }, [reduce]);

  if (reduce) {
    return (
      <section aria-labelledby="hero-title" className="relative">
        <div className="mx-auto flex w-full max-w-[100rem] flex-col items-center px-4 pt-8">
          <HangoutPill />
          <div className="mt-3 w-full">
            <GiantMark markRef={markRef} />
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-4 pt-8 pb-10 sm:px-6">
          <HeroCopy />
        </div>
        <div className="relative mx-auto h-[55vh] max-h-[34rem] w-full max-w-6xl px-4 sm:px-6">
          {webgl ? <SceneCanvas progress={scrollYProgress} active={false} still /> : <HeroBoard />}
        </div>
        <div id="how-it-works" className="mx-auto grid max-w-6xl gap-4 px-4 py-16 sm:px-6 md:grid-cols-3">
          <h2 className="bp-display col-span-full mb-2 text-5xl">How it works</h2>
          {STEPS.map((step, i) => (
            <StepCard key={step.title} step={step} index={i} />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section ref={sectionRef} aria-label="Welcome to babypandas" className="relative h-[460vh]">
      <span id="how-it-works" aria-hidden="true" className="absolute top-[118vh] left-0" />
      <div className="sticky top-0 h-svh overflow-hidden">
        <div className="absolute inset-0">{webgl ? <SceneCanvas progress={scrollYProgress} active={active} still={false} /> : <div className="flex size-full items-end justify-center pb-10"><div className="w-full max-w-xs"><HeroBoard /></div></div>}</div>

        <motion.div style={{ opacity: heroOpacity, y: heroY, scale: heroScale }} className="relative z-10 flex flex-col items-center px-4 pt-20 sm:pt-[5.5rem]">
          <HangoutPill />
          <div className="mt-3 w-full max-w-[100rem]">
            <GiantMark markRef={markRef} />
          </div>
          <div className="mt-5 sm:mt-10">
            <HeroCopy />
          </div>
        </motion.div>

        <motion.p style={{ opacity: hintOpacity }} className="bp-pixel absolute inset-x-0 bottom-5 z-10 flex items-center justify-center gap-2 text-xs text-muted-foreground" aria-hidden="true">
          Scroll to see how it works
          <ArrowDown className="size-3.5" />
        </motion.p>

        <h2 className="sr-only">How it works</h2>
        {STEPS.map((step, i) => (
          <AnimatedStep key={step.title} step={step} index={i} progress={scrollYProgress} />
        ))}

        <PixelDissolve progress={dissolve} colorVar="--foreground" className="z-20" />
      </div>
    </section>
  );
}

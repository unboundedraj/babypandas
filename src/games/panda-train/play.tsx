"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Pause,
  Play,
  RotateCcw,
  Trophy,
} from "lucide-react";
import { FullscreenButton, useFullscreen } from "@/components/game/fullscreen";
import { Button, buttonVariants } from "@/components/ui/button";
import { useLocalStore } from "@/hooks/use-local-store";
import { useRecordGame } from "@/hooks/use-record-game";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { displayName, useSession } from "@/lib/auth-client";
import { motionReducedNow } from "@/lib/motion";
import { settings } from "@/lib/settings";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import {
  SPEEDS,
  SPEED_LABEL,
  newGame,
  turn,
  update,
  type Dir,
  type Speed,
  type State,
  type TrainEvent,
} from "./engine";
import {
  Effects,
  Renderer,
  readPalette,
  soundFor,
  type Palette,
} from "./render";

const SLUG = "panda-train";
export const bestKey = (speed: Speed) => `${SLUG}-${speed}`;
const newSeed = () => Math.floor(Math.random() * 2 ** 31);
type Phase = "menu" | "playing" | "paused" | "over";

const KEYS: Record<string, Dir> = {
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
};
const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

export function PandaTrainPlay() {
  const params = useSearchParams();
  const raw = params.get("speed");
  const speed: Speed = SPEEDS.includes(raw as Speed)
    ? (raw as Speed)
    : "normal";
  return <Game key={speed} speed={speed} />;
}

function Game({ speed }: { speed: Speed }) {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestScores)[bestKey(speed)] ?? 0;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State | null>(null);
  const phaseRef = useRef<Phase>("menu");
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<Phase>("menu");
  const { ref: fullRef, ...fs } = useFullscreen();
  const [hud, setHud] = useState({
    score: 0,
    length: 3,
    stage: 0,
    waiting: true,
    slow: false,
  });
  const [banner, setBanner] = useState<{ text: string; key: number } | null>(
    null,
  );
  const [result, setResult] = useState<{
    score: number;
    best: boolean;
    length: number;
  } | null>(null);
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    if (!stateRef.current) stateRef.current = newGame(newSeed(), speed);
  }, [speed]);

  const start = useCallback(() => {
    stateRef.current = newGame(newSeed(), speed);
    startedAt.current = Date.now();
    setResult(null);
    setPhase("playing");
  }, [speed]);
  const togglePause = useCallback(
    () =>
      setPhase((p) =>
        p === "playing" ? "paused" : p === "paused" ? "playing" : p,
      ),
    [],
  );
  const clearBanner = useCallback(() => setBanner(null), []);

  const steer = useCallback((dir: Dir) => {
    if (phaseRef.current !== "playing" || !stateRef.current) return;
    turn(stateRef.current, dir);
  }, []);

  const onEvents = useCallback(
    (events: TrainEvent[]) => {
      for (const e of events) {
        if (e.type === "stage")
          setBanner({
            text: `Level ${e.stage + 1}: more rocks`,
            key: Date.now(),
          });
        if (e.type === "bonus")
          setBanner({
            text:
              e.kind === "gold" ? "Golden bamboo" : "A bao bun to slow down",
            key: Date.now(),
          });
        if (e.type === "crash") {
          const s = stateRef.current!;
          const isBest = settings.recordBestScore(bestKey(speed), s.score);
          setResult({ score: s.score, best: isBest, length: s.train.length });
          window.setTimeout(() => setPhase("over"), 650);
          void record({
            id: newRecordId(),
            slug: SLUG,
            mode: "solo",
            playedAt: Date.now(),
            players: [
              {
                name: session?.user
                  ? displayName(session.user)
                  : (settings.playerNames.get()[0] ?? "You"),
              },
            ],
            me: 0,
            result: { status: "win", winners: [0] },
            durationMs: Date.now() - startedAt.current,
            variant: `${SPEED_LABEL[speed]} · ${s.score.toLocaleString("en-US")} points`,
          });
        }
      }
    },
    [record, session, speed],
  );
  const onEventsRef = useRef(onEvents);
  useEffect(() => {
    onEventsRef.current = onEvents;
  }, [onEvents]);

  // Keyboard.
  useEffect(() => {
    function down(e: KeyboardEvent) {
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        e.code === "KeyP" ||
        e.code === "Escape" ||
        (e.code === "Space" &&
          phaseRef.current !== "menu" &&
          phaseRef.current !== "over")
      ) {
        e.preventDefault();
        togglePause();
        return;
      }
      const dir = KEYS[e.code];
      if (!dir || phaseRef.current !== "playing") return;
      e.preventDefault();
      if (!e.repeat) steer(dir);
    }
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [steer, togglePause]);

  useEffect(() => {
    const onHide = () => {
      if (document.hidden) setPhase((p) => (p === "playing" ? "paused" : p));
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  // The loop, and swipes on the field.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new Renderer(canvas);
    const fx = new Effects();
    let palette: Palette = readPalette();
    const fit = () => renderer.resize(canvas.clientWidth || 300);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);
    const theme = new MutationObserver(() => (palette = readPalette()));
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    let swipe: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      swipe = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    };
    const moveP = (e: PointerEvent) => {
      if (!swipe) return;
      const dx = e.clientX - swipe.x;
      const dy = e.clientY - swipe.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
      steer(
        Math.abs(dx) > Math.abs(dy)
          ? dx > 0
            ? "right"
            : "left"
          : dy > 0
            ? "down"
            : "up",
      );
      // Keep the finger down to swipe again from here.
      swipe = { x: e.clientX, y: e.clientY };
    };
    const up = () => (swipe = null);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", moveP);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);

    let last = performance.now();
    let frame = 0;
    let hudAt = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      if (!s) return;
      if (phaseRef.current === "playing") update(s, dt);
      const events = s.events;
      s.events = [];
      if (events.length && phaseRef.current !== "menu") {
        fx.consume(events, palette, !motionReducedNow());
        let n = 0;
        for (const e of events) {
          const name = soundFor(e);
          if (name && n < 2) {
            playSound(name);
            n++;
          }
        }
        onEventsRef.current(events);
      }
      const paused = phaseRef.current === "paused";
      fx.update(paused ? 0 : dt);
      renderer.draw(
        s,
        fx,
        palette,
        now / 1000,
        !paused && (!motionReducedNow() || s.phase === "play"),
      );
      if (now - hudAt > 100) {
        hudAt = now;
        const next = {
          score: s.score,
          length: s.train.length,
          stage: s.stage,
          waiting: s.phase === "ready",
          slow: s.slowMoves > 0,
        };
        setHud((h) =>
          h.score === next.score &&
          h.length === next.length &&
          h.stage === next.stage &&
          h.waiting === next.waiting &&
          h.slow === next.slow
            ? h
            : next,
        );
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      theme.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", moveP);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
    };
  }, [steer]);

  return (
    <div
      ref={fullRef}
      className={cn(
        "mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7",
        fs.active &&
          "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background",
      )}
    >
      <div
        className={cn(
          "mx-auto w-full min-w-[280px]",
          fs.active
            ? "max-w-[calc(100svh-8rem)]"
            : "max-w-[calc(100svh-13rem)]",
        )}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Link
            href="/games/panda-train"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Panda Train · {SPEED_LABEL[speed]}
          </Link>
          <div className="flex items-center gap-4">
            <Stat label="Score" value={hud.score.toLocaleString("en-US")} big />
            <Stat
              label="Best"
              value={Math.max(best, hud.score).toLocaleString("en-US")}
            />
            <Stat label="Pandas" value={String(hud.length)} />
            {(phase === "playing" || phase === "paused") && (
              <Button
                variant="outline"
                size="icon-lg"
                onClick={togglePause}
                aria-label={phase === "paused" ? "Resume" : "Pause"}
              >
                {phase === "paused" ? (
                  <Play aria-hidden="true" />
                ) : (
                  <Pause aria-hidden="true" />
                )}
              </Button>
            )}
            <FullscreenButton fs={fs} />
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {phase === "over"
            ? `The train crashed. Score ${result?.score ?? 0}.`
            : `Score ${hud.score}. ${hud.length} pandas.`}
        </p>

        <div className="relative overflow-hidden rounded-3xl border border-border bg-[var(--pt-grass-1)] shadow-clay">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="Panda Train field"
            className="block aspect-square w-full touch-none select-none"
          />
          {phase === "playing" && hud.waiting && (
            <p className="pointer-events-none absolute inset-x-0 top-[62%] text-center text-sm font-bold text-[var(--pt-text)]">
              Swipe or press an arrow key to roll
            </p>
          )}
          {phase === "playing" && hud.slow && (
            <p className="pointer-events-none absolute top-2 left-2 rounded-full bg-card/90 px-2.5 py-1 text-xs font-bold shadow-clay">
              Full belly: slow
            </p>
          )}
          {banner && phase === "playing" && (
            <Banner key={banner.key} text={banner.text} onDone={clearBanner} />
          )}
          {phase === "menu" && (
            <Overlay>
              <h1 className="bp-display text-5xl sm:text-6xl">Panda Train</h1>
              <p className="hidden max-w-xs text-muted-foreground sm:block">
                Lead the train to the bamboo. Every bite brings another baby
                panda along. Don’t hit the fence, the rocks or your own train.
              </p>
              <Button size="lg" onClick={start} autoFocus>
                <Play aria-hidden="true" />
                Start Game
              </Button>
            </Overlay>
          )}
          {phase === "paused" && (
            <Overlay>
              <p className="bp-pixel text-sm text-muted-foreground">Paused</p>
              <Button size="lg" onClick={togglePause} autoFocus>
                <Play aria-hidden="true" />
                Resume
              </Button>
            </Overlay>
          )}
          {phase === "over" && result && (
            <Overlay>
              <p className="bp-pixel text-sm text-muted-foreground">
                The train crashed · {result.length} pandas
              </p>
              <p className="bp-display text-6xl tabular-nums">
                {result.score.toLocaleString("en-US")}
              </p>
              {result.best ? (
                <p className="inline-flex items-center gap-1.5 rounded-full bg-highlight px-3 py-1 text-sm font-bold text-highlight-foreground">
                  <Trophy className="size-4" aria-hidden="true" />
                  New best at {SPEED_LABEL[speed]}
                </p>
              ) : (
                <p className="text-muted-foreground">
                  Best at {SPEED_LABEL[speed]}: {best.toLocaleString("en-US")}
                </p>
              )}
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="lg" onClick={start} autoFocus>
                  <RotateCcw aria-hidden="true" />
                  Play Again
                </Button>
                <Link
                  href="/games/panda-train"
                  className={buttonVariants({ variant: "outline", size: "lg" })}
                >
                  Change Speed
                </Link>
              </div>
            </Overlay>
          )}
        </div>
        <Pad steer={steer} />
        <p className="mt-3 hidden text-center text-sm text-muted-foreground sm:block pointer-coarse:hidden">
          Arrow keys or WASD to steer · Space or P to pause · F full screen
        </p>
      </div>
    </div>
  );
}

const padButton =
  "flex size-14 items-center justify-center rounded-2xl border border-border bg-card text-foreground shadow-puffy outline-none select-none touch-none transition-[transform,background-color] duration-75 active:scale-95 active:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50";

/** Arrow buttons for phones, for anyone who prefers tapping to swiping. */
function Pad({ steer }: { steer: (d: Dir) => void }) {
  const b = (dir: Dir, label: string, Icon: typeof ArrowUp, area: string) => (
    <button
      type="button"
      aria-label={label}
      className={cn(padButton, area)}
      onPointerDown={(e) => {
        e.preventDefault();
        steer(dir);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") steer(dir);
      }}
    >
      <Icon className="size-6" aria-hidden="true" />
    </button>
  );
  return (
    <div className="mx-auto mt-4 hidden w-fit grid-cols-3 gap-2 pointer-coarse:grid">
      {b("up", "Up", ArrowUp, "col-start-2")}
      {b("left", "Left", ArrowLeft, "col-start-1 row-start-2")}
      {b("down", "Down", ArrowDown, "col-start-2 row-start-2")}
      {b("right", "Right", ArrowRight, "col-start-3 row-start-2")}
    </div>
  );
}

function Stat({
  label,
  value,
  big,
}: {
  label: string;
  value: string;
  big?: boolean;
}) {
  return (
    <div className="flex flex-col items-start">
      <span className="bp-pixel text-[10px] text-muted-foreground">
        {label}
      </span>
      <span
        className={cn("font-black tabular-nums", big ? "text-2xl" : "text-lg")}
      >
        {value}
      </span>
    </div>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-background/70 p-6 text-center backdrop-blur-[3px]">
      {children}
    </div>
  );
}

function Banner({ text, onDone }: { text: string; onDone: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onDone, 1800);
    return () => window.clearTimeout(t);
  }, [onDone]);
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-[40%] flex justify-center"
      aria-hidden="true"
    >
      <p className="bp-pt-banner rounded-full bg-card/90 px-4 py-2 text-lg font-black shadow-clay">
        {text}
      </p>
    </div>
  );
}

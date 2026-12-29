"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause, Play, RotateCcw, Trophy } from "lucide-react";
import { PandaHead } from "@/components/brand/panda";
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
import { LIVES, newGame, step, steer, type Dir, type MazeEvent, type State } from "./engine";
import { Effects, Renderer, readPalette, soundFor, type Palette } from "./render";

const SLUG = "panda-maze";
const newSeed = () => Math.floor(Math.random() * 2 ** 31);
type Phase = "menu" | "playing" | "paused" | "over";
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
const KEYS: Record<string, Dir> = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" };

export function PandaMazePlay() {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestScores)[SLUG] ?? 0;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State | null>(null);
  const phaseRef = useRef<Phase>("menu");
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<Phase>("menu");
  const { ref: fullRef, ...fs } = useFullscreen();
  const [hud, setHud] = useState({ score: 0, lives: LIVES, level: 1, ready: true });
  const [result, setResult] = useState<{ score: number; level: number; best: boolean } | null>(null);
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    if (!stateRef.current) stateRef.current = newGame(newSeed());
    if (process.env.NODE_ENV === "development")
      (window as unknown as { __pandaMaze?: () => State | null }).__pandaMaze = () => stateRef.current;
  }, []);

  const start = useCallback(() => {
    stateRef.current = newGame(newSeed());
    startedAt.current = Date.now();
    setResult(null);
    setPhase("playing");
  }, []);
  const togglePause = useCallback(() => setPhase((p) => (p === "playing" ? "paused" : p === "paused" ? "playing" : p)), []);
  const move = useCallback((d: Dir) => {
    if (phaseRef.current === "playing" && stateRef.current) steer(stateRef.current, d);
  }, []);

  const onEvents = useCallback(
    (events: MazeEvent[]) => {
      if (!events.some((e) => e.type === "over")) return;
      const s = stateRef.current!;
      const isBest = settings.recordBestScore(SLUG, s.score);
      setResult({ score: s.score, level: s.level, best: isBest });
      setPhase((p) => (p === "playing" ? "over" : p));
      void record({
        id: newRecordId(),
        slug: SLUG,
        mode: "solo",
        playedAt: Date.now(),
        players: [{ name: session?.user ? displayName(session.user) : (settings.playerNames.get()[0] ?? "You") }],
        me: 0,
        result: { status: "win", winners: [0] },
        durationMs: Date.now() - startedAt.current,
        variant: `Level ${s.level} · ${s.score.toLocaleString("en-US")} points`,
      });
    },
    [record, session],
  );
  const onEventsRef = useRef(onEvents);
  useEffect(() => {
    onEventsRef.current = onEvents;
  }, [onEvents]);

  useEffect(() => {
    function down(e: KeyboardEvent) {
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "KeyP" || e.code === "Escape") {
        if (phaseRef.current === "playing" || phaseRef.current === "paused") togglePause();
        return;
      }
      const d = KEYS[e.code];
      if (!d || phaseRef.current !== "playing") return;
      e.preventDefault();
      move(d);
    }
    const onHide = () => {
      if (document.hidden) setPhase((p) => (p === "playing" ? "paused" : p));
    };
    window.addEventListener("keydown", down);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("keydown", down);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [move, togglePause]);

  // The loop, and swipes on the garden.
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
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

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
      move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
      swipe = { x: e.clientX, y: e.clientY };
    };
    const up = () => (swipe = null);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", moveP);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);

    let last = performance.now();
    let acc = 0;
    let frame = 0;
    let hudAt = 0;
    let munchAt = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      if (!s) return;
      if (phaseRef.current === "playing") {
        acc += dt;
        let n = 0;
        while (acc >= 1 / 60 && n < 8) {
          step(s);
          acc -= 1 / 60;
          n++;
        }
        if (n === 8) acc = 0;
      } else acc = 0;
      const events = s.events;
      s.events = [];
      if (events.length) {
        fx.consume(events);
        for (const e of events) {
          const name = soundFor(e);
          if (!name) continue;
          // Munching is quick: keep it to a soft patter.
          if (name === "munch") {
            if (now - munchAt < 140) continue;
            munchAt = now;
          }
          playSound(name);
        }
        onEventsRef.current(events);
      }
      const paused = phaseRef.current === "paused";
      fx.update(paused ? 0 : dt);
      renderer.draw(s, fx, palette, now / 1000, !paused && !motionReducedNow());
      if (now - hudAt > 100) {
        hudAt = now;
        const next = { score: s.score, lives: s.lives, level: s.level, ready: s.phase === "ready" };
        setHud((h) => (h.score === next.score && h.lives === next.lives && h.level === next.level && h.ready === next.ready ? h : next));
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
  }, [move]);

  return (
    <div
      ref={fullRef}
      className={cn(
        "mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7",
        fs.active && "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background",
      )}
    >
      <div className={cn("mx-auto w-full min-w-[280px]", fs.active ? "max-w-[calc((100svh-7rem)*0.905)]" : "max-w-[calc((100svh-12rem)*0.905)]")}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Link
            href="/games/panda-maze"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Panda Maze
          </Link>
          <div className="flex items-center gap-4">
            <Stat label="Score" value={hud.score.toLocaleString("en-US")} big />
            <Stat label="Level" value={`${hud.level}`} />
            <div className="flex flex-col items-start">
              <span className="bp-pixel text-[10px] text-muted-foreground">Lives</span>
              <span className="flex h-7 items-center gap-0.5" aria-label={`${hud.lives} of ${LIVES} lives left`}>
                {Array.from({ length: LIVES }, (_, i) => (
                  <PandaHead key={i} className={cn("w-6 transition-opacity", i < hud.lives ? "opacity-100" : "opacity-20")} />
                ))}
              </span>
            </div>
            <Stat label="Best" value={Math.max(best, hud.score).toLocaleString("en-US")} />
            {(phase === "playing" || phase === "paused") && (
              <Button variant="outline" size="icon-lg" onClick={togglePause} aria-label={phase === "paused" ? "Resume" : "Pause"}>
                {phase === "paused" ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
              </Button>
            )}
            <FullscreenButton fs={fs} />
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {phase === "over" ? `Game over at level ${result?.level ?? 1}. Score ${result?.score ?? 0}.` : `Level ${hud.level}. ${hud.lives} lives.`}
        </p>
        <div className="relative overflow-hidden rounded-3xl border border-border bg-[var(--pm-mortar)] shadow-clay">
          <canvas ref={canvasRef} role="img" aria-label="Panda Maze garden" className="block aspect-[494/546] w-full touch-none select-none" />
          {phase === "playing" && hud.ready && (
            <p className="pointer-events-none absolute inset-x-8 top-[56%] rounded-2xl bg-card/90 px-4 py-3 text-center text-sm font-bold shadow-clay">
              <span className="pointer-coarse:hidden">Press an arrow key to start munching.</span>
              <span className="hidden pointer-coarse:inline">Swipe or tap an arrow to start munching.</span>
            </p>
          )}
          {phase === "menu" && (
            <Overlay>
              <h1 className="bp-display text-5xl text-[var(--pm-moon)] sm:text-6xl">Panda Maze</h1>
              <p className="max-w-xs text-sm text-[var(--pm-moon)]/85 sm:text-base">
                Munch every bamboo shoot in the moonlit garden. Keep away from the fox, the raccoon, the badger and the hedgehog, unless a lantern has scared them.
              </p>
              <Button size="lg" onClick={start} autoFocus>
                <Play aria-hidden="true" />
                Start Game
              </Button>
            </Overlay>
          )}
          {phase === "paused" && (
            <Overlay>
              <p className="bp-pixel text-sm text-[var(--pm-moon)]/85">Paused</p>
              <Button size="lg" onClick={togglePause} autoFocus>
                <Play aria-hidden="true" />
                Resume
              </Button>
            </Overlay>
          )}
          {phase === "over" && result && (
            <Overlay>
              <p className="bp-pixel text-sm text-[var(--pm-moon)]/85">Caught on level {result.level}</p>
              <p className="bp-display text-6xl text-[var(--pm-moon)] tabular-nums">{result.score.toLocaleString("en-US")}</p>
              {result.best ? (
                <p className="inline-flex items-center gap-1.5 rounded-full bg-highlight px-3 py-1 text-sm font-bold text-highlight-foreground">
                  <Trophy className="size-4" aria-hidden="true" />
                  New best on this device
                </p>
              ) : (
                <p className="text-[var(--pm-moon)]/85">Best: {best.toLocaleString("en-US")}</p>
              )}
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="lg" onClick={start} autoFocus>
                  <RotateCcw aria-hidden="true" />
                  Play Again
                </Button>
                <Link href="/games/panda-maze" className={buttonVariants({ variant: "outline", size: "lg" })}>
                  Back to Game
                </Link>
              </div>
            </Overlay>
          )}
        </div>
        {(phase === "playing" || phase === "paused") && <Pad steer={move} />}
        <p className="mt-3 hidden text-center text-sm text-muted-foreground sm:block pointer-coarse:hidden">
          Arrow keys or WASD to move · P pause · F full screen
        </p>
      </div>
    </div>
  );
}

const padButton =
  "flex size-14 items-center justify-center rounded-2xl border border-border bg-card text-foreground shadow-puffy outline-none select-none touch-none transition-[transform,background-color] duration-75 active:scale-95 active:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50";

/** Arrow buttons for phones, for anyone who prefers tapping to swiping. */
function Pad({ steer: go }: { steer: (d: Dir) => void }) {
  const b = (dir: Dir, label: string, Icon: typeof ArrowUp, area: string) => (
    <button
      type="button"
      aria-label={label}
      className={cn(padButton, area)}
      onPointerDown={(e) => {
        e.preventDefault();
        go(dir);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") go(dir);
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

function Stat({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="flex flex-col items-start">
      <span className="bp-pixel text-[10px] text-muted-foreground">{label}</span>
      <span className={cn("font-black tabular-nums", big ? "text-2xl" : "text-lg")}>{value}</span>
    </div>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[var(--pm-ink)]/65 p-6 text-center backdrop-blur-[3px]">
      {children}
    </div>
  );
}

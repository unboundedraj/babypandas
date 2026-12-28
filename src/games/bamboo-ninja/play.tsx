"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Pause, Play, RotateCcw, Trophy, X } from "lucide-react";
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
import { LIVES, NO_INPUT, STEP, newGame, step, timeLeft, type Input, type NinjaEvent, type State, type Style } from "./engine";
import { Effects, Renderer, readPalette, soundFor, type Palette, type TrailPoint } from "./render";

const SLUG = "bamboo-ninja";
export const STYLES: Style[] = ["classic", "zen"];
export const STYLE_LABEL: Record<Style, string> = { classic: "Classic", zen: "Zen" };
export const bestKey = (style: Style) => `${SLUG}-${style}`;
const newSeed = () => Math.floor(Math.random() * 2 ** 31);
type Phase = "menu" | "playing" | "paused" | "over";

export function BambooNinjaPlay() {
  const params = useSearchParams();
  const raw = params.get("style");
  const style: Style = STYLES.includes(raw as Style) ? (raw as Style) : "classic";
  return <Game key={style} style={style} />;
}

function Game({ style }: { style: Style }) {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestScores)[bestKey(style)] ?? 0;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State | null>(null);
  const phaseRef = useRef<Phase>("menu");
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<Phase>("menu");
  const { ref: fullRef, ...fs } = useFullscreen();
  const [hud, setHud] = useState({ score: 0, lives: LIVES, left: 90 });
  const [result, setResult] = useState<{ score: number; sliced: number; best: boolean; boom: boolean } | null>(null);
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    if (!stateRef.current) stateRef.current = newGame(newSeed(), style);
    if (process.env.NODE_ENV === "development")
      (window as unknown as { __bambooNinja?: () => State | null }).__bambooNinja = () => stateRef.current;
  }, [style]);

  const start = useCallback(() => {
    stateRef.current = newGame(newSeed(), style);
    startedAt.current = Date.now();
    setResult(null);
    setPhase("playing");
  }, [style]);
  const togglePause = useCallback(() => setPhase((p) => (p === "playing" ? "paused" : p === "paused" ? "playing" : p)), []);

  const onEvents = useCallback(
    (events: NinjaEvent[]) => {
      if (!events.some((e) => e.type === "over")) return;
      const s = stateRef.current!;
      const boom = events.some((e) => e.type === "boom");
      const isBest = settings.recordBestScore(bestKey(style), s.score);
      setResult({ score: s.score, sliced: s.sliced, best: isBest, boom });
      window.setTimeout(() => setPhase((p) => (p === "playing" ? "over" : p)), boom ? 1100 : 700);
      void record({
        id: newRecordId(),
        slug: SLUG,
        mode: "solo",
        playedAt: Date.now(),
        players: [{ name: session?.user ? displayName(session.user) : (settings.playerNames.get()[0] ?? "You") }],
        me: 0,
        result: { status: "win", winners: [0] },
        durationMs: Date.now() - startedAt.current,
        variant: `${STYLE_LABEL[style]} · ${s.score.toLocaleString("en-US")} points`,
      });
    },
    [record, session, style],
  );
  const onEventsRef = useRef(onEvents);
  useEffect(() => {
    onEventsRef.current = onEvents;
  }, [onEvents]);

  useEffect(() => {
    function down(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "KeyP" || e.code === "Escape") {
        if (phaseRef.current === "playing" || phaseRef.current === "paused") togglePause();
      }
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
  }, [togglePause]);

  // The loop, the blade and the pointer.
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

    // The blade: one swipe at a time, from the first finger or a held mouse button.
    let blade: { id: number; pointer: number; last: [number, number] } | null = null;
    let strokes = 0;
    let pending: Input["cuts"] = [];
    let trail: (TrailPoint & { at: number })[] = [];
    const point = (e: PointerEvent): [number, number] => {
      const r = canvas.getBoundingClientRect();
      return renderer.toField(e.clientX - r.left, e.clientY - r.top);
    };
    const down = (e: PointerEvent) => {
      if (phaseRef.current !== "playing" || blade) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      const p = point(e);
      blade = { id: ++strokes, pointer: e.pointerId, last: p };
      trail = [{ x: p[0], y: p[1], t: 0, at: performance.now() }];
      if (!motionReducedNow()) playSound("swish");
    };
    const move = (e: PointerEvent) => {
      if (!blade || e.pointerId !== blade.pointer) return;
      const p = point(e);
      pending.push([blade.last[0], blade.last[1], p[0], p[1]]);
      blade.last = p;
      trail.push({ x: p[0], y: p[1], t: 0, at: performance.now() });
      if (trail.length > 40) trail.shift();
    };
    const up = (e: PointerEvent) => {
      if (blade && e.pointerId === blade.pointer) blade = null;
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);

    let last = performance.now();
    let acc = 0;
    let frame = 0;
    let hudAt = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      if (!s) return;
      if (phaseRef.current === "playing") {
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 8) {
          // The whole path since the last frame goes into the first step.
          step(s, n === 0 ? { cuts: pending, stroke: blade?.id ?? 0 } : { ...NO_INPUT, stroke: blade?.id ?? 0 });
          if (n === 0) pending = [];
          acc -= STEP;
          n++;
        }
        if (n === 8) acc = 0;
      } else {
        acc = 0;
        pending = [];
      }
      const events = s.events;
      s.events = [];
      if (events.length) {
        fx.consume(events, palette, !motionReducedNow());
        let sounds = 0;
        for (const e of events) {
          const name = soundFor(e);
          if (name && sounds < 3) {
            playSound(name);
            sounds++;
          }
        }
        onEventsRef.current(events);
      }
      const paused = phaseRef.current === "paused";
      fx.update(paused ? 0 : dt);
      for (const p of trail) p.t = (now - p.at) / 1000;
      trail = trail.filter((p) => p.t < 0.2);
      renderer.draw(s, fx, palette, trail, now / 1000, !paused && !motionReducedNow());
      if (now - hudAt > 100) {
        hudAt = now;
        const next = { score: s.score, lives: s.lives, left: Math.ceil(timeLeft(s)) };
        setHud((h) => (h.score === next.score && h.lives === next.lives && h.left === next.left ? h : next));
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      theme.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
    };
  }, []);

  return (
    <div
      ref={fullRef}
      className={cn(
        "mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7",
        fs.active && "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background",
      )}
    >
      <div className={cn("mx-auto w-full min-w-[280px]", fs.active ? "max-w-[calc((100svh-7rem)*0.842)]" : "max-w-[calc((100svh-12rem)*0.842)]")}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Link
            href="/games/bamboo-ninja"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Bamboo Ninja
          </Link>
          <div className="flex items-center gap-4">
            <Stat label="Score" value={hud.score.toLocaleString("en-US")} big />
            {style === "classic" ? (
              <div className="flex flex-col items-start">
                <span className="bp-pixel text-[10px] text-muted-foreground">Lives</span>
                <span className="flex h-7 items-center gap-0.5" aria-label={`${hud.lives} of ${LIVES} lives left`}>
                  {Array.from({ length: LIVES }, (_, i) => (
                    <X
                      key={i}
                      className={cn("size-5", i < LIVES - hud.lives ? "text-highlight" : "text-muted-foreground/35")}
                      strokeWidth={3.5}
                      aria-hidden="true"
                    />
                  ))}
                </span>
              </div>
            ) : (
              <Stat label="Time" value={`${hud.left}s`} />
            )}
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
          {phase === "over" ? `Game over. Score ${result?.score ?? 0}.` : ""}
        </p>
        <div className="relative overflow-hidden rounded-3xl border border-border bg-[var(--bn-wood-dark)] shadow-clay">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="Bamboo Ninja dojo wall"
            className="block aspect-[640/760] w-full cursor-crosshair touch-none select-none"
          />
          {phase === "menu" && (
            <Overlay>
              <h1 className="bp-display text-5xl text-[var(--bn-cream)] sm:text-6xl">Bamboo Ninja</h1>
              <p className="max-w-xs text-sm text-[var(--bn-cream)]/80 sm:text-base">
                {style === "classic"
                  ? "Swipe to slice everything tossed up. Let three drop and it's over, and never cut a firecracker."
                  : "Ninety seconds, no firecrackers. Slice as much as you can."}
              </p>
              <Button size="lg" onClick={start} autoFocus>
                <Play aria-hidden="true" />
                Start {STYLE_LABEL[style]}
              </Button>
            </Overlay>
          )}
          {phase === "paused" && (
            <Overlay>
              <p className="bp-pixel text-sm text-[var(--bn-cream)]/80">Paused</p>
              <Button size="lg" onClick={togglePause} autoFocus>
                <Play aria-hidden="true" />
                Resume
              </Button>
            </Overlay>
          )}
          {phase === "over" && result && (
            <Overlay>
              <p className="bp-pixel text-sm text-[var(--bn-cream)]/80">
                {result.boom ? "Firecracker" : style === "zen" ? "Time's up" : "Three dropped"} · {result.sliced} sliced
              </p>
              <p className="bp-display text-6xl text-[var(--bn-cream)] tabular-nums">{result.score.toLocaleString("en-US")}</p>
              {result.best ? (
                <p className="inline-flex items-center gap-1.5 rounded-full bg-highlight px-3 py-1 text-sm font-bold text-highlight-foreground">
                  <Trophy className="size-4" aria-hidden="true" />
                  New best on this device
                </p>
              ) : (
                <p className="text-[var(--bn-cream)]/80">Best: {best.toLocaleString("en-US")}</p>
              )}
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="lg" onClick={start} autoFocus>
                  <RotateCcw aria-hidden="true" />
                  Play Again
                </Button>
                <Link href="/games/bamboo-ninja" className={buttonVariants({ variant: "outline", size: "lg" })}>
                  Back to Game
                </Link>
              </div>
            </Overlay>
          )}
        </div>
        <p className="mt-3 hidden text-center text-sm text-muted-foreground sm:block pointer-coarse:hidden">
          Hold the mouse button and swipe to slice · P pause · F full screen
        </p>
      </div>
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
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[var(--bn-ink)]/60 p-6 text-center backdrop-blur-[3px]">
      {children}
    </div>
  );
}

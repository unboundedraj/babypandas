"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArcadeHeader, MenuOverlay, PausedOverlay, ResultOverlay, Stat, type ArcadePhase } from "@/components/game/arcade-ui";
import { useFullscreen } from "@/components/game/fullscreen";
import { useLocalStore } from "@/hooks/use-local-store";
import { useRecordGame } from "@/hooks/use-record-game";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { displayName, useSession } from "@/lib/auth-client";
import { motionReducedNow } from "@/lib/motion";
import { settings } from "@/lib/settings";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import { STEP, drop, newGame, score, step, type StackEvent, type State } from "./engine";
import { Effects, Renderer, readPalette, soundFor, type Palette } from "./render";

const SLUG = "pagoda-stack";
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

export function PagodaStackPlay() {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestScores)[SLUG] ?? 0;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State>(newGame());
  const phaseRef = useRef<ArcadePhase>("menu");
  const dropQueued = useRef(false);
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<ArcadePhase>("menu");
  const [hud, setHud] = useState({ floors: 0, perfects: 0 });
  const [result, setResult] = useState<{ floors: number; best: boolean; perfects: number } | null>(null);
  const { ref: fullRef, ...fs } = useFullscreen();
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    if (process.env.NODE_ENV === "development") (window as unknown as { __pagodaStack?: () => State }).__pagodaStack = () => stateRef.current;
  }, []);

  const start = useCallback(() => {
    stateRef.current = newGame();
    startedAt.current = Date.now();
    setResult(null);
    setHud({ floors: 0, perfects: 0 });
    setPhase("playing");
  }, []);
  const togglePause = useCallback(() => setPhase((p) => (p === "playing" ? "paused" : p === "paused" ? "playing" : p)), []);
  const press = useCallback(() => {
    if (phaseRef.current === "playing") dropQueued.current = true;
  }, []);

  const onEvents = useCallback(
    (events: StackEvent[], s: State) => {
      if (!events.some((e) => e.type === "miss")) return;
      const floors = score(s);
      const isBest = settings.recordBestScore(SLUG, floors);
      const me = session?.user ? displayName(session.user) : (settings.playerNames.get()[0] ?? "You");
      void record({
        id: newRecordId(),
        slug: SLUG,
        mode: "solo",
        playedAt: Date.now(),
        players: [{ name: me }],
        me: 0,
        result: { status: "win", winners: [0] },
        durationMs: Date.now() - startedAt.current,
        variant: `${floors} ${floors === 1 ? "storey" : "storeys"} · ${s.perfects} perfect`,
      });
      window.setTimeout(() => {
        setResult({ floors, best: isBest, perfects: s.perfects });
        setPhase("over");
      }, 900);
    },
    [record, session],
  );
  const onEventsRef = useRef(onEvents);
  useEffect(() => {
    onEventsRef.current = onEvents;
  }, [onEvents]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      if ((e.code === "KeyP" || e.code === "Escape") && (phaseRef.current === "playing" || phaseRef.current === "paused")) {
        e.preventDefault();
        togglePause();
        return;
      }
      if ((e.code === "Space" || e.code === "Enter" || e.code === "ArrowDown") && phaseRef.current === "playing") {
        e.preventDefault();
        if (!e.repeat) press();
      }
    };
    const vis = () => document.hidden && setPhase((p) => (p === "playing" ? "paused" : p));
    window.addEventListener("keydown", kd);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("keydown", kd);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [press, togglePause]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new Renderer(canvas);
    const fx = new Effects();
    let palette: Palette = readPalette();
    const fit = () => renderer.resize(canvas.clientWidth || 300);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    const theme = new MutationObserver(() => (palette = readPalette()));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    let frame = 0;
    let last = performance.now();
    let acc = 0;
    let hudAt = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      if (phaseRef.current === "playing") {
        if (dropQueued.current) {
          dropQueued.current = false;
          drop(s);
        }
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 8) {
          step(s);
          acc -= STEP;
          n++;
        }
        if (n === 8) acc = 0;
      } else {
        acc = 0;
        dropQueued.current = false;
      }
      const events = s.events;
      s.events = [];
      if (events.length) {
        fx.consume(events, s, !motionReducedNow());
        for (const e of events) {
          const name = soundFor(e);
          if (name) playSound(name);
        }
        onEventsRef.current(events, s);
      }
      const paused = phaseRef.current === "paused" || phaseRef.current === "menu";
      fx.update(paused ? 0 : dt);
      renderer.draw(s, fx, palette, now / 1000, !paused && !motionReducedNow(), dt);
      if (now - hudAt > 80) {
        hudAt = now;
        setHud((h) => (h.floors === score(s) && h.perfects === s.perfects ? h : { floors: score(s), perfects: s.perfects }));
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      theme.disconnect();
    };
  }, []);

  return (
    <div ref={fullRef} className={cn("mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7", fs.active && "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background")}>
      <div className={cn("mx-auto w-full", fs.active ? "max-w-[calc((100svh-7rem)*0.7)]" : "max-w-[min(28rem,calc((100svh-11rem)*0.7))]")}>
        <ArcadeHeader slug={SLUG} name="Pagoda Stack" phase={phase} onTogglePause={togglePause} fs={fs}>
          <Stat label="Storeys" value={String(hud.floors)} big />
          <Stat label="Best" value={String(Math.max(best, hud.floors))} />
        </ArcadeHeader>
        <p className="sr-only" aria-live="polite">
          {phase === "over" && result ? `The tower is done at ${result.floors} storeys.` : ""}
        </p>
        <div className="relative overflow-hidden rounded-3xl border border-border bg-[var(--ps2-sky)] shadow-clay">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="Pagoda Stack tower"
            className="block aspect-[7/10] w-full touch-none select-none"
            onPointerDown={(e) => {
              e.preventDefault();
              press();
            }}
          />
          {phase === "menu" && <MenuOverlay title="Pagoda Stack" text="Each storey slides in. Tap or press Space to drop it on the tower. Only the part that lands stays, so line them up." onStart={start} />}
          {phase === "paused" && <PausedOverlay onResume={togglePause} />}
          {phase === "over" && result && (
            <ResultOverlay
              slug={SLUG}
              why={`The tower is done · ${result.perfects} perfect ${result.perfects === 1 ? "drop" : "drops"}`}
              value={`${result.floors}`}
              isBest={result.best}
              bestText={`Best: ${best} storeys`}
              onAgain={start}
            />
          )}
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          <span className="pointer-coarse:hidden">Space, Enter or a click drops the storey · P pause · F full screen</span>
          <span className="hidden pointer-coarse:inline">Tap anywhere on the tower to drop the storey</span>
        </p>
      </div>
    </div>
  );
}

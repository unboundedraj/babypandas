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
import { KINDS, STEP, W, aim, drop, newGame, step, type DropEvent, type State } from "./engine";
import { Effects, Renderer, readPalette, soundFor, type Palette } from "./render";

const SLUG = "dumpling-drop";
const newSeed = () => Math.floor(Math.random() * 2 ** 31);
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

export function DumplingDropPlay() {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestScores)[SLUG] ?? 0;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State>(newGame(1));
  const phaseRef = useRef<ArcadePhase>("menu");
  const keys = useRef({ left: false, right: false });
  const dropQueued = useRef(false);
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<ArcadePhase>("menu");
  const [hud, setHud] = useState({ score: 0, next: 0, top: 0 });
  const [result, setResult] = useState<{ score: number; best: boolean; top: number } | null>(null);
  const { ref: fullRef, ...fs } = useFullscreen();
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    if (process.env.NODE_ENV === "development") (window as unknown as { __dumplingDrop?: () => State }).__dumplingDrop = () => stateRef.current;
  }, []);

  const start = useCallback(() => {
    stateRef.current = newGame(newSeed());
    startedAt.current = Date.now();
    setResult(null);
    setPhase("playing");
  }, []);
  const togglePause = useCallback(() => setPhase((p) => (p === "playing" ? "paused" : p === "paused" ? "playing" : p)), []);

  const onEvents = useCallback(
    (events: DropEvent[], s: State) => {
      if (!events.some((e) => e.type === "over")) return;
      const isBest = settings.recordBestScore(SLUG, s.score);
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
        variant: `${s.score.toLocaleString("en-US")} points · ${KINDS[s.top].name}`,
      });
      window.setTimeout(() => {
        setResult({ score: s.score, best: isBest, top: s.top });
        setPhase("over");
      }, 700);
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
      if (phaseRef.current !== "playing") return;
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        keys.current.left = true;
        e.preventDefault();
      }
      if (e.code === "ArrowRight" || e.code === "KeyD") {
        keys.current.right = true;
        e.preventDefault();
      }
      if ((e.code === "Space" || e.code === "ArrowDown" || e.code === "KeyS" || e.code === "Enter") && !e.repeat) {
        e.preventDefault();
        dropQueued.current = true;
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") keys.current.left = false;
      if (e.code === "ArrowRight" || e.code === "KeyD") keys.current.right = false;
    };
    const vis = () => {
      if (document.hidden) setPhase((p) => (p === "playing" ? "paused" : p));
    };
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [togglePause]);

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
    const worldX = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return ((e.clientX - r.left) / r.width) * W;
    };
    let pressing: number | null = null;
    const down = (e: PointerEvent) => {
      if (phaseRef.current !== "playing") return;
      e.preventDefault();
      pressing = e.pointerId;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Aiming still works.
      }
      aim(stateRef.current, worldX(e));
    };
    const moveP = (e: PointerEvent) => {
      if (phaseRef.current !== "playing") return;
      if (e.pointerType === "mouse" || pressing === e.pointerId) aim(stateRef.current, worldX(e));
    };
    const up = (e: PointerEvent) => {
      if (pressing !== e.pointerId) return;
      pressing = null;
      aim(stateRef.current, worldX(e));
      dropQueued.current = true;
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", moveP);
    canvas.addEventListener("pointerup", up);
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
        const turn = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0);
        if (turn) aim(s, s.aimX + turn * 260 * dt);
        if (dropQueued.current) {
          dropQueued.current = false;
          drop(s);
        }
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 6) {
          step(s);
          acc -= STEP;
          n++;
        }
        if (n === 6) acc = 0;
      } else {
        acc = 0;
        dropQueued.current = false;
      }
      const events = s.events;
      s.events = [];
      if (events.length) {
        fx.consume(events, !motionReducedNow());
        for (const e of events) {
          const name = soundFor(e);
          if (name) playSound(name);
        }
        onEventsRef.current(events, s);
      }
      const paused = phaseRef.current === "paused" || phaseRef.current === "menu";
      fx.update(paused ? 0 : dt);
      renderer.draw(s, fx, palette, now / 1000, !paused && !motionReducedNow());
      if (now - hudAt > 100) {
        hudAt = now;
        setHud((h) => (h.score === s.score && h.next === s.next && h.top === s.top ? h : { score: s.score, next: s.next, top: s.top }));
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      theme.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", moveP);
      canvas.removeEventListener("pointerup", up);
    };
  }, []);

  return (
    <div ref={fullRef} className={cn("mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7", fs.active && "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background")}>
      <div className={cn("mx-auto w-full", fs.active ? "max-w-[calc((100svh-9rem)*0.643)]" : "max-w-[min(28rem,calc((100svh-12rem)*0.643))]")}>
        <ArcadeHeader slug={SLUG} name="Dumpling Drop" phase={phase} onTogglePause={togglePause} fs={fs}>
          <Stat label="Score" value={hud.score.toLocaleString("en-US")} big />
          <Stat label="Best" value={Math.max(best, hud.score).toLocaleString("en-US")} />
        </ArcadeHeader>
        <p className="sr-only" aria-live="polite">
          {phase === "over" && result ? `The steamer is full. ${result.score} points.` : ""}
        </p>
        <div className="relative overflow-hidden rounded-3xl border-[6px] border-[var(--dd-bamboo-dark)] bg-[var(--dd-bamboo)] shadow-clay">
          <canvas ref={canvasRef} role="img" aria-label="Dumpling Drop steamer" className="block aspect-[360/560] w-full touch-none select-none" />
          {phase === "menu" && <MenuOverlay title="Dumpling Drop" text="Drop dim sum into the steamer. Two of the same that touch merge into the next one up. Keep the steamer below the red string." onStart={start} />}
          {phase === "paused" && <PausedOverlay onResume={togglePause} />}
          {phase === "over" && result && (
            <ResultOverlay slug={SLUG} why={`The steamer is full · biggest: ${KINDS[result.top].name}`} value={result.score.toLocaleString("en-US")} isBest={result.best} bestText={`Best: ${best.toLocaleString("en-US")}`} onAgain={start} />
          )}
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          Next: <strong className="text-foreground">{KINDS[hud.next].name}</strong> · biggest so far: <strong className="text-foreground">{KINDS[hud.top].name}</strong>
        </p>
        <p className="mt-1 text-center text-sm text-muted-foreground">
          <span className="pointer-coarse:hidden">Move the mouse or ← → to aim · click or Space to drop · P pause</span>
          <span className="hidden pointer-coarse:inline">Drag to aim, lift your finger to drop</span>
        </p>
      </div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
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
import { STEP, newGame, press, score, step, type CrossEvent, type Death, type Dir, type State } from "./engine";
import { Effects, Renderer, readPalette, soundFor, type Palette } from "./render";

const SLUG = "panda-crossing";
const newSeed = () => Math.floor(Math.random() * 2 ** 31);
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
const KEYS: Record<string, Dir> = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", Space: "up" };
const WHY: Record<Death, string> = {
  car: "Bumped by traffic",
  splash: "Fell in the river",
  swept: "Swept downstream",
  train: "Caught by a train",
  hawk: "Snatched by a hawk",
};

export function PandaCrossingPlay() {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestScores)[SLUG] ?? 0;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State>(newGame(1));
  const phaseRef = useRef<ArcadePhase>("menu");
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<ArcadePhase>("menu");
  const [hud, setHud] = useState({ score: 0, shoots: 0, ready: true });
  const [result, setResult] = useState<{ score: number; best: boolean; why: string; rows: number } | null>(null);
  const { ref: fullRef, ...fs } = useFullscreen();
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    if (process.env.NODE_ENV === "development") (window as unknown as { __pandaCrossing?: () => State }).__pandaCrossing = () => stateRef.current;
  }, []);

  const start = useCallback(() => {
    stateRef.current = newGame(newSeed());
    startedAt.current = Date.now();
    setResult(null);
    setPhase("playing");
  }, []);
  const togglePause = useCallback(() => setPhase((p) => (p === "playing" ? "paused" : p === "paused" ? "playing" : p)), []);
  const hop = useCallback((d: Dir) => {
    if (phaseRef.current !== "playing") return;
    press(stateRef.current, d);
  }, []);

  const onEvents = useCallback(
    (events: CrossEvent[], s: State) => {
      const dead = events.find((e) => e.type === "dead");
      if (!dead || dead.type !== "dead") return;
      const total = score(s);
      const isBest = settings.recordBestScore(SLUG, total);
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
        variant: `${total} points · ${s.best} rows`,
      });
      window.setTimeout(() => {
        setResult({ score: total, best: isBest, why: WHY[dead.why], rows: s.best });
        setPhase("over");
      }, dead.why === "hawk" ? 1300 : 900);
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
      const d = KEYS[e.code];
      if (d && phaseRef.current === "playing") {
        e.preventDefault();
        if (!e.repeat) hop(d);
      }
    };
    const vis = () => {
      if (document.hidden) setPhase((p) => (p === "playing" ? "paused" : p));
    };
    window.addEventListener("keydown", kd);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("keydown", kd);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [hop, togglePause]);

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
    // A tap hops forward; a swipe hops that way.
    let swipe: { x: number; y: number; id: number } | null = null;
    const down = (e: PointerEvent) => {
      if (phaseRef.current !== "playing") return;
      e.preventDefault();
      swipe = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    const up = (e: PointerEvent) => {
      if (!swipe || swipe.id !== e.pointerId) return;
      const dx = e.clientX - swipe.x;
      const dy = e.clientY - swipe.y;
      swipe = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return hop("up");
      hop(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
    };
    canvas.addEventListener("pointerdown", down);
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
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 8) {
          step(s);
          acc -= STEP;
          n++;
        }
        if (n === 8) acc = 0;
      } else acc = 0;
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
      if (now - hudAt > 80) {
        hudAt = now;
        const next = { score: score(s), shoots: s.shoots, ready: s.phase === "ready" };
        setHud((h) => (h.score === next.score && h.shoots === next.shoots && h.ready === next.ready ? h : next));
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      theme.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointerup", up);
    };
  }, [hop]);

  const pad = (d: Dir, Icon: typeof ArrowUp, label: string, className = "") => (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        hop(d);
      }}
      className={`flex size-14 items-center justify-center rounded-2xl border border-border bg-card text-foreground shadow-puffy outline-none select-none touch-none active:scale-95 active:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 ${className}`}
    >
      <Icon className="size-6" aria-hidden="true" />
    </button>
  );

  return (
    <div ref={fullRef} className={cn("mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7", fs.active && "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background")}>
      <div className={cn("mx-auto w-full", fs.active ? "max-w-[calc((100svh-7rem)*0.6875)]" : "max-w-[min(28rem,calc((100svh-12rem)*0.6875))]")}>
        <ArcadeHeader slug={SLUG} name="Panda Crossing" phase={phase} onTogglePause={togglePause} fs={fs}>
          <Stat label="Score" value={String(hud.score)} big />
          <Stat label="Best" value={String(Math.max(best, hud.score))} />
        </ArcadeHeader>
        <p className="sr-only" aria-live="polite">
          {phase === "over" && result ? `${result.why}. ${result.score} points.` : ""}
        </p>
        <div className="relative overflow-hidden rounded-3xl border border-border bg-[var(--pc2-grass)] shadow-clay">
          <canvas ref={canvasRef} role="img" aria-label="Panda Crossing: hop across roads, rivers and rails" className="block aspect-[440/640] w-full touch-none select-none" />
          {phase === "playing" && hud.ready && (
            <p className="pointer-events-none absolute inset-x-6 top-[20%] mx-auto max-w-xs rounded-2xl bg-card/90 px-4 py-3 text-center text-sm font-bold shadow-clay">
              <span className="pointer-coarse:hidden">Press ↑ or W to hop forward.</span>
              <span className="hidden pointer-coarse:inline">Tap to hop forward, swipe to hop sideways.</span>
            </p>
          )}
          {phase === "menu" && <MenuOverlay title="Panda Crossing" text="Hop as far as you can. Dodge the traffic, ride the logs across rivers, wait for trains, and keep moving: a hawk circles behind you." onStart={start} />}
          {phase === "paused" && <PausedOverlay onResume={togglePause} />}
          {phase === "over" && result && (
            <ResultOverlay slug={SLUG} why={`${result.why} · ${result.rows} rows`} value={String(result.score)} isBest={result.best} bestText={`Best: ${best}`} onAgain={start} />
          )}
        </div>
        {phase === "playing" && (
          <div className="mx-auto mt-4 hidden w-fit grid-cols-3 grid-rows-2 gap-2 pointer-coarse:grid">
            <span />
            {pad("up", ArrowUp, "Hop forward")}
            <span />
            {pad("left", ArrowLeft, "Hop left")}
            {pad("down", ArrowDown, "Hop back")}
            {pad("right", ArrowRight, "Hop right")}
          </div>
        )}
        <p className="mt-3 hidden text-center text-sm text-muted-foreground sm:block pointer-coarse:hidden">Arrow keys or W A S D hop · Space hops forward · P pause · F full screen</p>
      </div>
    </div>
  );
}

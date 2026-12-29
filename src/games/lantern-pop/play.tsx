"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Repeat } from "lucide-react";
import { ArcadeHeader, MenuOverlay, PausedOverlay, ResultOverlay, Stat, type ArcadePhase } from "@/components/game/arcade-ui";
import { useFullscreen } from "@/components/game/fullscreen";
import { Button } from "@/components/ui/button";
import { useLocalStore } from "@/hooks/use-local-store";
import { useRecordGame } from "@/hooks/use-record-game";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { displayName, useSession } from "@/lib/auth-client";
import { motionReducedNow } from "@/lib/motion";
import { settings } from "@/lib/settings";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import { H, LAUNCH, STEP, W, clampAim, fire, newGame, step, swap, type LanternEvent, type State } from "./engine";
import { Effects, Renderer, readPalette, soundFor, type Palette } from "./render";

const SLUG = "lantern-pop";
const newSeed = () => Math.floor(Math.random() * 2 ** 31);
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

export function LanternPopPlay() {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestScores)[SLUG] ?? 0;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const stateRef = useRef<State>(newGame(1));
  const phaseRef = useRef<ArcadePhase>("menu");
  const keys = useRef({ left: false, right: false });
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<ArcadePhase>("menu");
  const [hud, setHud] = useState({ score: 0, level: 1, misses: 0, perRow: 8 });
  const [result, setResult] = useState<{ score: number; best: boolean; level: number } | null>(null);
  const { ref: fullRef, ...fs } = useFullscreen();
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    if (process.env.NODE_ENV === "development") (window as unknown as { __lanternPop?: () => State }).__lanternPop = () => stateRef.current;
  }, []);

  const start = useCallback(() => {
    stateRef.current = newGame(newSeed());
    startedAt.current = Date.now();
    setResult(null);
    setPhase("playing");
  }, []);
  const togglePause = useCallback(() => setPhase((p) => (p === "playing" ? "paused" : p === "paused" ? "playing" : p)), []);
  const shoot = useCallback(() => {
    if (phaseRef.current !== "playing" || !rendererRef.current) return;
    fire(stateRef.current, rendererRef.current.aim);
  }, []);
  const doSwap = useCallback(() => {
    if (phaseRef.current !== "playing") return;
    swap(stateRef.current);
    playSound("tap");
  }, []);

  const onEvents = useCallback(
    (events: LanternEvent[], s: State) => {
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
        variant: `Level ${s.level} · ${s.score.toLocaleString("en-US")} points`,
      });
      window.setTimeout(() => {
        setResult({ score: s.score, best: isBest, level: s.level });
        setPhase("over");
      }, 800);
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
      if ((e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") && !e.repeat) {
        e.preventDefault();
        shoot();
      }
      if ((e.code === "KeyX" || e.code === "KeyS" || e.code === "ArrowDown") && !e.repeat) {
        e.preventDefault();
        doSwap();
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") keys.current.left = false;
      if (e.code === "ArrowRight" || e.code === "KeyD") keys.current.right = false;
    };
    const vis = () => document.hidden && setPhase((p) => (p === "playing" ? "paused" : p));
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [doSwap, shoot, togglePause]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new Renderer(canvas);
    rendererRef.current = renderer;
    const fx = new Effects();
    let palette: Palette = readPalette();
    const fit = () => renderer.resize(canvas.clientWidth || 300);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    const theme = new MutationObserver(() => (palette = readPalette()));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    // Aim with the pointer; release (or click) fires.
    const toWorld = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
    };
    const aimAt = (e: PointerEvent) => {
      const p = toWorld(e);
      if (p.y < LAUNCH.y - 6) renderer.aim = clampAim(Math.atan2(LAUNCH.y - p.y, p.x - LAUNCH.x));
      return p;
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
      aimAt(e);
    };
    const moveP = (e: PointerEvent) => {
      if (phaseRef.current !== "playing") return;
      if (e.pointerType === "mouse" || pressing === e.pointerId) aimAt(e);
    };
    const up = (e: PointerEvent) => {
      if (pressing !== e.pointerId) return;
      pressing = null;
      const p = aimAt(e);
      if (p.y < LAUNCH.y - 6) shoot();
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", moveP);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", () => (pressing = null));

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
        const turn = (keys.current.right ? -1 : 0) + (keys.current.left ? 1 : 0);
        if (turn) renderer.aim = clampAim(renderer.aim + turn * 1.6 * dt);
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
        fx.consume(events, s, palette, !motionReducedNow());
        for (const e of events) {
          const name = soundFor(e);
          if (name) playSound(name);
        }
        onEventsRef.current(events, s);
      }
      const paused = phaseRef.current !== "playing" && phaseRef.current !== "over";
      fx.update(paused ? 0 : dt);
      renderer.draw(s, fx, palette, now / 1000, !paused && !motionReducedNow());
      if (now - hudAt > 100) {
        hudAt = now;
        setHud((h) => (h.score === s.score && h.level === s.level && h.misses === s.misses && h.perRow === s.perRow ? h : { score: s.score, level: s.level, misses: s.misses, perRow: s.perRow }));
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
  }, [shoot]);

  const left = hud.perRow - hud.misses;
  return (
    <div ref={fullRef} className={cn("mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7", fs.active && "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background")}>
      <div className={cn("mx-auto w-full", fs.active ? "max-w-[calc((100svh-9rem)*0.62)]" : "max-w-[min(28rem,calc((100svh-13rem)*0.62))]")}>
        <ArcadeHeader slug={SLUG} name="Lantern Pop" phase={phase} onTogglePause={togglePause} fs={fs}>
          <Stat label="Score" value={hud.score.toLocaleString("en-US")} big />
          <Stat label="Level" value={String(hud.level)} />
          <Stat label="Best" value={Math.max(best, hud.score).toLocaleString("en-US")} />
        </ArcadeHeader>
        <p className="sr-only" aria-live="polite">
          {phase === "over" && result ? `The lanterns reached the line. ${result.score} points.` : ""}
        </p>
        <div className="relative overflow-hidden rounded-3xl border border-border bg-[var(--lp-sky-top)] shadow-clay">
          <canvas ref={canvasRef} role="img" aria-label="Lantern Pop: aim the launcher at the lanterns" className="block aspect-[396/640] w-full touch-none select-none" />
          {phase === "menu" && <MenuOverlay title="Lantern Pop" text="Aim and fire lanterns. Three or more of a colour pop, and anything left hanging drops. Keep the lanterns above the line." onStart={start} />}
          {phase === "paused" && <PausedOverlay onResume={togglePause} />}
          {phase === "over" && result && (
            <ResultOverlay slug={SLUG} why={`The lanterns reached the line · level ${result.level}`} value={result.score.toLocaleString("en-US")} isBest={result.best} bestText={`Best: ${best.toLocaleString("en-US")}`} onAgain={start} />
          )}
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {phase === "playing" ? (
              <>
                The lanterns come down in <strong className="tabular-nums text-foreground">{left}</strong> {left === 1 ? "shot" : "shots"} without a pop
              </>
            ) : (
              <span className="pointer-coarse:hidden">Aim with the mouse or ← →, click or Space to fire</span>
            )}
          </p>
          <Button variant="outline" size="lg" onClick={doSwap} disabled={phase !== "playing"}>
            <Repeat aria-hidden="true" />
            Swap
          </Button>
        </div>
        <p className="mt-2 hidden text-center text-sm text-muted-foreground sm:block pointer-coarse:hidden">Mouse or ← → to aim · click, Space or ↑ to fire · X to swap · P pause · F full screen</p>
        <p className="mt-2 hidden text-center text-sm text-muted-foreground pointer-coarse:block">Drag to aim, lift your finger to fire</p>
      </div>
    </div>
  );
}

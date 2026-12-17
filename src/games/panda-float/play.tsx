"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Pause, Play, RotateCcw, Trophy } from "lucide-react";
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
  NO_INPUT,
  STEP,
  metres,
  newGame,
  score,
  step,
  type FloatEvent,
  type State,
} from "./engine";
import {
  Effects,
  Renderer,
  readPalette,
  soundFor,
  type Palette,
} from "./render";

const SLUG = "panda-float";
const newSeed = () => Math.floor(Math.random() * 2 ** 31);
type Phase = "menu" | "playing" | "paused" | "over";
const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
/** A touch counts as a tap (swat) if it's this short and this still. */
const TAP_MS = 220;
const TAP_PX = 14;

export function PandaFloatPlay() {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestScores)[SLUG] ?? 0;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State | null>(null);
  const phaseRef = useRef<Phase>("menu");
  const keys = useRef({ left: false, right: false, swat: false });
  const pointer = useRef<{ target: number | null; swatUntil: number }>({
    target: null,
    swatUntil: 0,
  });
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<Phase>("menu");
  const { ref: fullRef, ...fs } = useFullscreen();
  const [hud, setHud] = useState({ score: 0, metres: 0, waiting: true });
  const [banner, setBanner] = useState<{ text: string; key: number } | null>(
    null,
  );
  const [result, setResult] = useState<{
    score: number;
    metres: number;
    best: boolean;
  } | null>(null);
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    if (!stateRef.current) stateRef.current = newGame(newSeed());
  }, []);

  const start = useCallback(() => {
    stateRef.current = newGame(newSeed());
    startedAt.current = Date.now();
    pointer.current = { target: null, swatUntil: 0 };
    setResult(null);
    setPhase("playing");
  }, []);
  const togglePause = useCallback(
    () =>
      setPhase((p) =>
        p === "playing" ? "paused" : p === "paused" ? "playing" : p,
      ),
    [],
  );
  const clearBanner = useCallback(() => setBanner(null), []);

  const onEvents = useCallback(
    (events: FloatEvent[]) => {
      for (const e of events) {
        if (e.type === "milestone")
          setBanner({ text: `${e.metres} m`, key: Date.now() });
        if (e.type === "pop") {
          const s = stateRef.current!;
          const total = score(s);
          const isBest = settings.recordBestScore(SLUG, total);
          setResult({ score: total, metres: metres(s), best: isBest });
          window.setTimeout(
            () => setPhase((p) => (p === "playing" ? "over" : p)),
            1100,
          );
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
            variant: `${metres(s).toLocaleString("en-US")} m · ${total.toLocaleString("en-US")} points`,
          });
        }
      }
    },
    [record, session],
  );
  const onEventsRef = useRef(onEvents);
  useEffect(() => {
    onEventsRef.current = onEvents;
  }, [onEvents]);

  // Keyboard.
  useEffect(() => {
    const map: Record<string, "left" | "right" | "swat"> = {
      ArrowLeft: "left",
      KeyA: "left",
      ArrowRight: "right",
      KeyD: "right",
      Space: "swat",
      ArrowUp: "swat",
      KeyW: "swat",
    };
    function down(e: KeyboardEvent) {
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "KeyP" || e.code === "Escape") {
        if (phaseRef.current === "playing" || phaseRef.current === "paused")
          togglePause();
        return;
      }
      const c = map[e.code];
      if (!c || phaseRef.current !== "playing") return;
      e.preventDefault();
      keys.current[c] = true;
      if (c !== "swat") pointer.current.target = null;
    }
    function up(e: KeyboardEvent) {
      const c = map[e.code];
      if (c) keys.current[c] = false;
    }
    const blur = () =>
      (keys.current = { left: false, right: false, swat: false });
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [togglePause]);

  useEffect(() => {
    const onHide = () => {
      if (document.hidden) setPhase((p) => (p === "playing" ? "paused" : p));
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  // The loop and the pointer.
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

    const fieldX = (e: PointerEvent) =>
      renderer.toField(e.clientX - canvas.getBoundingClientRect().left);
    const touches = new Map<
      number,
      { x: number; y: number; at: number; moved: boolean }
    >();
    const swat = () => (pointer.current.swatUntil = performance.now() + 60);
    const down = (e: PointerEvent) => {
      if (phaseRef.current !== "playing") return;
      if (e.pointerType === "mouse") {
        pointer.current.target = fieldX(e);
        swat();
        return;
      }
      canvas.setPointerCapture(e.pointerId);
      // A second finger always swats.
      if (touches.size > 0) swat();
      touches.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        at: performance.now(),
        moved: false,
      });
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === "mouse") {
        pointer.current.target = fieldX(e);
        return;
      }
      const t = touches.get(e.pointerId);
      if (!t) return;
      if (Math.abs(e.clientX - t.x) + Math.abs(e.clientY - t.y) > TAP_PX)
        t.moved = true;
      // The first finger steers.
      if (e.pointerId === touches.keys().next().value)
        pointer.current.target = fieldX(e);
    };
    const up = (e: PointerEvent) => {
      const t = touches.get(e.pointerId);
      touches.delete(e.pointerId);
      if (t && !t.moved && performance.now() - t.at < TAP_MS) swat();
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
      const running =
        phaseRef.current === "playing" || phaseRef.current === "over";
      if (running) {
        acc += dt;
        const input = {
          ...NO_INPUT,
          target: pointer.current.target,
          left: keys.current.left,
          right: keys.current.right,
          swat: keys.current.swat || now < pointer.current.swatUntil,
        };
        let n = 0;
        while (acc >= STEP && n < 8) {
          step(s, input);
          acc -= STEP;
          n++;
        }
        if (n === 8) acc = 0;
      } else acc = 0;
      const events = s.events;
      s.events = [];
      if (events.length && phaseRef.current !== "menu") {
        fx.consume(events, palette, !motionReducedNow());
        let sounds = 0;
        for (const e of events) {
          const name = soundFor(e);
          if (name && sounds < 2) {
            playSound(name);
            sounds++;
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
          score: score(s),
          metres: metres(s),
          waiting: s.phase === "ready",
        };
        setHud((h) =>
          h.score === next.score &&
          h.metres === next.metres &&
          h.waiting === next.waiting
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
        fs.active &&
          "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background",
      )}
    >
      <div
        className={cn(
          "mx-auto w-full min-w-[280px]",
          fs.active
            ? "max-w-[calc((100svh-7rem)*0.615)]"
            : "max-w-[calc((100svh-12rem)*0.615)]",
        )}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Link
            href="/games/panda-float"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Panda Float
          </Link>
          <div className="flex items-center gap-4">
            <Stat
              label="Height"
              value={`${hud.metres.toLocaleString("en-US")} m`}
              big
            />
            <Stat label="Score" value={hud.score.toLocaleString("en-US")} />
            <Stat
              label="Best"
              value={Math.max(best, hud.score).toLocaleString("en-US")}
            />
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
            ? `The balloon popped at ${result?.metres ?? 0} metres. Score ${result?.score ?? 0}.`
            : `${hud.metres} metres. Score ${hud.score}.`}
        </p>
        <div className="relative overflow-hidden rounded-3xl border border-border bg-[var(--pf-day-bottom)] shadow-clay">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="Panda Float sky"
            className="block aspect-[480/780] w-full touch-none select-none"
          />
          {phase === "playing" && hud.waiting && (
            <p className="pointer-events-none absolute inset-x-6 top-[30%] rounded-2xl bg-card/90 px-4 py-3 text-center text-sm font-bold shadow-clay">
              <span className="pointer-coarse:hidden">
                Move the mouse or press ← → to float. Click or press Space to
                swat.
              </span>
              <span className="hidden pointer-coarse:inline">
                Drag to float left and right. Tap to swat.
              </span>
            </p>
          )}
          {banner && phase === "playing" && (
            <Banner key={banner.key} text={banner.text} onDone={clearBanner} />
          )}
          {phase === "menu" && (
            <Overlay>
              <h1 className="bp-display text-5xl sm:text-6xl">Panda Float</h1>
              <p className="max-w-xs text-sm text-muted-foreground sm:text-base">
                Float through the gaps in the bamboo and keep clear of the
                pinwheels. Swat birds and acorns away before they pop your
                balloon.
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
                Popped at {result.metres.toLocaleString("en-US")} m
              </p>
              <p className="bp-display text-6xl tabular-nums">
                {result.score.toLocaleString("en-US")}
              </p>
              {result.best ? (
                <p className="inline-flex items-center gap-1.5 rounded-full bg-highlight px-3 py-1 text-sm font-bold text-highlight-foreground">
                  <Trophy className="size-4" aria-hidden="true" />
                  New best on this device
                </p>
              ) : (
                <p className="text-muted-foreground">
                  Best: {best.toLocaleString("en-US")}
                </p>
              )}
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="lg" onClick={start} autoFocus>
                  <RotateCcw aria-hidden="true" />
                  Play Again
                </Button>
                <Link
                  href="/games/panda-float"
                  className={buttonVariants({ variant: "outline", size: "lg" })}
                >
                  Back to Game
                </Link>
              </div>
            </Overlay>
          )}
        </div>
        <p className="mt-3 hidden text-center text-sm text-muted-foreground sm:block pointer-coarse:hidden">
          Mouse or ← → to float · click or Space to swat · P pause · F full screen
        </p>
      </div>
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
      className="pointer-events-none absolute inset-x-0 top-[18%] flex justify-center"
      aria-hidden="true"
    >
      <p className="bp-pt-banner bp-display text-5xl text-white [text-shadow:0_2px_12px_rgb(0_0_0/0.35)]">
        {text}
      </p>
    </div>
  );
}

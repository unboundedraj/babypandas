"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronsLeft, ChevronsRight, Fuel } from "lucide-react";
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
import { STEP, newGame, score, step, type DriveEvent, type Input, type State } from "./engine";
import { Effects, Renderer, VIEW_H, VIEW_W, readPalette, soundFor, type Palette } from "./render";

const SLUG = "panda-drive";
const newSeed = () => Math.floor(Math.random() * 2 ** 31);
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

export function PandaDrivePlay() {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestScores)[SLUG] ?? 0;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State>(newGame(1));
  const phaseRef = useRef<ArcadePhase>("menu");
  const keys = useRef(new Set<string>());
  const touch = useRef<Input>({ gas: false, brake: false });
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<ArcadePhase>("menu");
  const [hud, setHud] = useState({ m: 0, coins: 0, fuel: 100, ready: true });
  const [result, setResult] = useState<{ score: number; m: number; coins: number; why: string; best: boolean } | null>(null);
  const { ref: fullRef, ...fs } = useFullscreen();
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    if (process.env.NODE_ENV === "development") (window as unknown as { __pandaDrive?: () => State }).__pandaDrive = () => stateRef.current;
  }, []);

  const start = useCallback(() => {
    stateRef.current = newGame(newSeed());
    startedAt.current = Date.now();
    setResult(null);
    setPhase("playing");
  }, []);
  const togglePause = useCallback(() => setPhase((q) => (q === "playing" ? "paused" : q === "paused" ? "playing" : q)), []);

  const onEvents = useCallback(
    (events: DriveEvent[], s: State) => {
      const crash = events.find((e) => e.type === "crash");
      if (!crash || crash.type !== "crash") return;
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
        variant: `${s.best} m · ${s.coins} coins`,
      });
      window.setTimeout(() => {
        setResult({ score: total, m: s.best, coins: s.coins, why: crash.why === "head" ? "Bumped the panda's head" : "Out of fuel", best: isBest });
        setPhase("over");
      }, 1000);
    },
    [record, session],
  );
  const onEventsRef = useRef(onEvents);
  useEffect(() => {
    onEventsRef.current = onEvents;
  }, [onEvents]);

  useEffect(() => {
    const codes = ["ArrowRight", "ArrowLeft", "KeyD", "KeyA", "ArrowUp", "ArrowDown", "KeyW", "KeyS", "Space"];
    const kd = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      if ((e.code === "KeyP" || e.code === "Escape") && (phaseRef.current === "playing" || phaseRef.current === "paused")) {
        e.preventDefault();
        togglePause();
        return;
      }
      if (codes.includes(e.code) && phaseRef.current === "playing") {
        e.preventDefault();
        keys.current.add(e.code);
      }
    };
    const ku = (e: KeyboardEvent) => keys.current.delete(e.code);
    const vis = () => {
      if (document.hidden) setPhase((q) => (q === "playing" ? "paused" : q));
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
    // Pressing the right half of the field is gas, the left half brake.
    const presses = new Map<number, "gas" | "brake">();
    const sync = () => {
      const v = [...presses.values()];
      touch.current = { gas: v.includes("gas"), brake: v.includes("brake") };
    };
    const down = (e: PointerEvent) => {
      if (phaseRef.current !== "playing") return;
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      presses.set(e.pointerId, e.clientX - r.left > r.width / 2 ? "gas" : "brake");
      sync();
    };
    const up = (e: PointerEvent) => {
      presses.delete(e.pointerId);
      sync();
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("pointerleave", up);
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
        const k = keys.current;
        const input: Input = {
          gas: k.has("ArrowRight") || k.has("KeyD") || k.has("ArrowUp") || k.has("KeyW") || k.has("Space") || touch.current.gas,
          brake: k.has("ArrowLeft") || k.has("KeyA") || k.has("ArrowDown") || k.has("KeyS") || touch.current.brake,
        };
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 6) {
          step(s, input);
          acc -= STEP;
          n++;
        }
        if (n === 6) acc = 0;
      } else acc = 0;
      const events = s.events;
      s.events = [];
      const motion = !motionReducedNow();
      if (events.length) {
        fx.consume(events, palette, motion);
        for (const e of events) {
          const name = soundFor(e);
          if (name) playSound(name);
        }
        onEventsRef.current(events, s);
      }
      fx.update(phaseRef.current === "playing" ? dt : 0, s, palette, motion);
      renderer.draw(s, fx, palette, now / 1000);
      if (now - hudAt > 100) {
        hudAt = now;
        const next = { m: s.best, coins: s.coins, fuel: Math.round(s.fuel), ready: s.phase === "ready" };
        setHud((h) => (h.m === next.m && h.coins === next.coins && h.fuel === next.fuel && h.ready === next.ready ? h : next));
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      theme.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("pointerleave", up);
    };
  }, []);

  const pedal = (key: keyof Input, label: string, Icon: typeof Fuel) => (
    <button
      type="button"
      aria-label={label}
      className={cn("flex h-20 items-center justify-center gap-2 rounded-2xl border border-border text-base font-bold shadow-puffy outline-none select-none touch-none active:scale-95 focus-visible:ring-3 focus-visible:ring-ring/50", key === "gas" ? "bg-primary text-primary-foreground" : "bg-card")}
      onPointerDown={(e) => {
        e.preventDefault();
        try {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        } catch {
          // Holding still works.
        }
        touch.current = { ...touch.current, [key]: true };
      }}
      onPointerUp={() => (touch.current = { ...touch.current, [key]: false })}
      onPointerCancel={() => (touch.current = { ...touch.current, [key]: false })}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Icon className="size-6" aria-hidden="true" />
      {label}
    </button>
  );

  return (
    <div ref={fullRef} className={cn("mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7", fs.active && "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background")}>
      <div className={cn("mx-auto w-full", fs.active ? "max-w-[calc((100svh-7rem)*1.78)]" : "max-w-5xl")}>
        <ArcadeHeader slug={SLUG} name="Panda Drive" phase={phase} onTogglePause={togglePause} fs={fs}>
          <Stat label="Distance" value={`${hud.m} m`} big />
          <Stat label="Coins" value={String(hud.coins)} />
          <Stat label="Best" value={String(Math.max(best, hud.m + hud.coins * 5))} />
        </ArcadeHeader>
        <div className="mb-2 flex items-center gap-2" role="meter" aria-label="Fuel" aria-valuemin={0} aria-valuemax={100} aria-valuenow={hud.fuel}>
          <Fuel className={cn("size-4", hud.fuel < 25 ? "text-destructive" : "text-muted-foreground")} aria-hidden="true" />
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-muted">
            <div className={cn("h-full rounded-full transition-[width] duration-150", hud.fuel < 25 ? "bg-destructive" : "bg-player-3")} style={{ width: `${hud.fuel}%` }} />
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {phase === "over" && result ? `${result.why}. ${result.m} metres.` : ""}
        </p>
        <div className="relative overflow-hidden rounded-3xl border border-border shadow-clay">
          <canvas ref={canvasRef} role="img" aria-label="Panda Drive hills" className="block w-full touch-none select-none" style={{ aspectRatio: `${VIEW_W}/${VIEW_H}` }} />
          {phase === "playing" && hud.ready && (
            <p className="pointer-events-none absolute inset-x-6 top-[18%] mx-auto max-w-sm rounded-2xl bg-card/90 px-4 py-3 text-center text-sm font-bold shadow-clay">
              <span className="pointer-coarse:hidden">Hold → or D for gas, ← or A to brake.</span>
              <span className="hidden pointer-coarse:inline">Hold Gas to drive.</span>
            </p>
          )}
          {phase === "menu" && <MenuOverlay title="Panda Drive" text="Drive the bamboo buggy as far as you can. Gas and brake also tilt it in the air. Grab fuel cans and coins, and don't land on the panda's head." onStart={start} />}
          {phase === "paused" && <PausedOverlay onResume={togglePause} />}
          {phase === "over" && result && <ResultOverlay slug={SLUG} why={`${result.why} · ${result.m} m · ${result.coins} coins`} value={result.score.toLocaleString("en-US")} isBest={result.best} bestText={`Best: ${best.toLocaleString("en-US")}`} onAgain={start} />}
        </div>
        {phase === "playing" && (
          <div className="mx-auto mt-4 hidden max-w-md grid-cols-2 gap-3 pointer-coarse:grid">
            {pedal("brake", "Brake", ChevronsLeft)}
            {pedal("gas", "Gas", ChevronsRight)}
          </div>
        )}
        <p className="mt-3 hidden text-center text-sm text-muted-foreground sm:block pointer-coarse:hidden">→ or D gas · ← or A brake (both tilt the buggy in the air) · P pause · F full screen</p>
      </div>
    </div>
  );
}

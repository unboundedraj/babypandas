"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Hand, Wind } from "lucide-react";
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
import { IDLE, LAPS, STEP, TRACKS, newRace, pathOf, player, standings, step, type Input, type RallyEvent, type State } from "./engine";
import { Effects, Renderer, VIEW_H, VIEW_W, readPalette, soundFor, type Palette } from "./render";

const SLUG = "bamboo-rally";
export const bestKey = (id: string) => `${SLUG}-${id}`;
export const raceClock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;
const ORD = ["1st", "2nd", "3rd", "4th"];
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

export function BambooRallyPlay() {
  const p = useSearchParams();
  const t = Number(p.get("track"));
  const track = Number.isInteger(t) && t >= 0 && t < TRACKS.length ? t : 0;
  return <Race key={track} track={track} />;
}

function Race({ track }: { track: number }) {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestTimes)[bestKey(TRACKS[track].id)];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State>(newRace(track));
  const phaseRef = useRef<ArcadePhase>("menu");
  const keys = useRef(new Set<string>());
  const touch = useRef<Input>({ ...IDLE });
  const [phase, setPhase] = useState<ArcadePhase>("menu");
  const [hud, setHud] = useState({ place: 4, lap: 1, time: 0 });
  const [result, setResult] = useState<{ place: number; time: number; bestLap: number; best: boolean } | null>(null);
  const { ref: fullRef, ...fs } = useFullscreen();
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      const w = window as unknown as { __bambooRally?: () => State; __bambooRallyPath?: typeof pathOf };
      w.__bambooRally = () => stateRef.current;
      w.__bambooRallyPath = pathOf;
    }
  }, []);

  const start = useCallback(() => {
    const me = session?.user ? displayName(session.user) : (settings.playerNames.get()[0] ?? "You");
    stateRef.current = newRace(track, me);
    setResult(null);
    setPhase("playing");
  }, [session, track]);
  const togglePause = useCallback(() => setPhase((q) => (q === "playing" ? "paused" : q === "paused" ? "playing" : q)), []);

  const onEvents = useCallback(
    (events: RallyEvent[], s: State) => {
      const fin = events.find((e) => e.type === "finish" && e.kart === 3);
      if (!fin || fin.type !== "finish") return;
      const place = standings(s).findIndex((k) => k.id === 3) + 1;
      const isBest = settings.recordBestTime(bestKey(s.track.id), Math.round(fin.time * 1000));
      void record({
        id: newRecordId(),
        slug: SLUG,
        mode: "solo",
        playedAt: Date.now(),
        players: [{ name: player(s).name }],
        me: 0,
        result: { status: "win", winners: [0] },
        durationMs: Math.round(fin.time * 1000),
        variant: `${s.track.name} · ${ORD[place - 1]} · ${raceClock(fin.time)}`,
      });
      window.setTimeout(() => {
        setResult({ place, time: fin.time, bestLap: Math.min(...s.lapTimes), best: isBest });
        setPhase("over");
      }, 1200);
    },
    [record],
  );
  const onEventsRef = useRef(onEvents);
  useEffect(() => {
    onEventsRef.current = onEvents;
  }, [onEvents]);

  useEffect(() => {
    const codes = ["ArrowLeft", "ArrowRight", "ArrowDown", "KeyA", "KeyD", "KeyS", "Space", "ShiftLeft", "ShiftRight"];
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
        const t = touch.current;
        const input: Input = {
          left: k.has("ArrowLeft") || k.has("KeyA") || t.left,
          right: k.has("ArrowRight") || k.has("KeyD") || t.right,
          brake: k.has("ArrowDown") || k.has("KeyS") || t.brake,
          drift: k.has("Space") || k.has("ShiftLeft") || k.has("ShiftRight") || t.drift,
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
        fx.consume(events, s, palette, motion);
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
        const me = player(s);
        const next = { place: standings(s).findIndex((x) => x.id === 3) + 1, lap: Math.min(LAPS, me.lap + 1), time: s.time };
        setHud((h) => (h.place === next.place && h.lap === next.lap && Math.abs(h.time - next.time) < 0.09 ? h : next));
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      theme.disconnect();
    };
  }, []);

  const hold = (key: keyof Input, label: string, Icon: typeof ArrowLeft) => (
    <button
      type="button"
      aria-label={label}
      className="flex h-16 items-center justify-center gap-1.5 rounded-2xl border border-border bg-card text-sm font-bold shadow-puffy outline-none select-none touch-none active:scale-95 active:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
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
      <Icon className="size-5" aria-hidden="true" />
      {label}
    </button>
  );

  return (
    <div ref={fullRef} className={cn("mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7", fs.active && "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background")}>
      <div className={cn("mx-auto w-full", fs.active ? "max-w-[calc((100svh-7rem)*1.6)]" : "max-w-5xl")}>
        <ArcadeHeader slug={SLUG} name={TRACKS[track].name} phase={phase} onTogglePause={togglePause} fs={fs}>
          <Stat label="Place" value={ORD[hud.place - 1]} big />
          <Stat label="Lap" value={`${hud.lap}/${LAPS}`} />
          <Stat label="Time" value={raceClock(hud.time)} />
        </ArcadeHeader>
        <p className="sr-only" aria-live="polite">
          {phase === "over" && result ? `Finished ${ORD[result.place - 1]} in ${raceClock(result.time)}.` : `Lap ${hud.lap} of ${LAPS}, ${ORD[hud.place - 1]}.`}
        </p>
        <div className="relative overflow-hidden rounded-3xl border border-border shadow-clay">
          <canvas ref={canvasRef} role="img" aria-label={`${TRACKS[track].name} race`} className="block w-full touch-none select-none" style={{ aspectRatio: `${VIEW_W}/${VIEW_H}` }} />
          {phase === "menu" && <MenuOverlay title="Bamboo Rally" text={`Three laps of ${TRACKS[track].name} against three panda racers. Your kart drives itself forward: steer, brake, and drift through turns for a turbo.`} onStart={start} startLabel="Start Race" />}
          {phase === "paused" && <PausedOverlay onResume={togglePause} />}
          {phase === "over" && result && (
            <ResultOverlay
              slug={SLUG}
              why={`${ORD[result.place - 1]} place · best lap ${raceClock(result.bestLap)}`}
              value={raceClock(result.time)}
              isBest={result.best}
              bestText={best ? `Best: ${raceClock(best / 1000)}` : ""}
              onAgain={start}
            />
          )}
        </div>
        {phase === "playing" && (
          <div className="mx-auto mt-4 hidden max-w-xl grid-cols-4 gap-2 pointer-coarse:grid">
            {hold("left", "Left", ArrowLeft)}
            {hold("right", "Right", ArrowRight)}
            {hold("drift", "Drift", Wind)}
            {hold("brake", "Brake", Hand)}
          </div>
        )}
        <p className="mt-3 hidden text-center text-sm text-muted-foreground sm:block pointer-coarse:hidden">← → or A D steer · ↓ or S brake · hold Space or Shift while turning to drift · P pause · F full screen</p>
      </div>
    </div>
  );
}

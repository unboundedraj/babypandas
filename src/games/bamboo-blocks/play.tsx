"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDownToLine, ChevronDown, ChevronLeft, ChevronRight, Repeat, RotateCcw, RotateCw } from "lucide-react";
import { ArcadeHeader, MenuOverlay, PausedOverlay, ResultOverlay, Stat, soloRecord, type ArcadePhase } from "@/components/game/arcade-ui";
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
import { STEP, hardDrop, hold, move, newGame, rotate, setSoft, step, type BlockEvent, type State } from "./engine";
import { Effects, Renderer, readPalette, soundFor, type Palette } from "./render";

const SLUG = "bamboo-blocks";
const DAS = 0.16;
const ARR = 0.045;
const newSeed = () => Math.floor(Math.random() * 2 ** 31);
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

type Held = { dir: -1 | 1; t: number; next: number } | null;

export function BambooBlocksPlay() {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestScores)[SLUG] ?? 0;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const stateRef = useRef<State>(newGame(1));
  const phaseRef = useRef<ArcadePhase>("menu");
  const heldRef = useRef<Held>(null);
  const softKeys = useRef(new Set<string>());
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<ArcadePhase>("menu");
  const [hud, setHud] = useState({ score: 0, lines: 0, level: 1 });
  const [result, setResult] = useState<{ score: number; lines: number; level: number; best: boolean } | null>(null);
  const { ref: fullRef, ...fs } = useFullscreen();
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    if (process.env.NODE_ENV === "development") (window as unknown as { __bambooBlocks?: () => State }).__bambooBlocks = () => stateRef.current;
  }, []);

  const start = useCallback(() => {
    stateRef.current = newGame(newSeed());
    heldRef.current = null;
    softKeys.current.clear();
    startedAt.current = Date.now();
    setResult(null);
    setHud({ score: 0, lines: 0, level: 1 });
    setPhase("playing");
  }, []);
  const togglePause = useCallback(() => setPhase((p) => (p === "playing" ? "paused" : p === "paused" ? "playing" : p)), []);
  const act = useCallback((fn: (s: State) => void) => {
    if (phaseRef.current === "playing") fn(stateRef.current);
  }, []);
  const syncSoft = useCallback(() => setSoft(stateRef.current, softKeys.current.size > 0), []);

  const onEvents = useCallback(
    (events: BlockEvent[], s: State) => {
      if (!events.some((e) => e.type === "over")) return;
      const isBest = settings.recordBestScore(SLUG, s.score);
      const me = session?.user ? displayName(session.user) : (settings.playerNames.get()[0] ?? "You");
      void record({ id: newRecordId(), ...soloRecord(SLUG, me, startedAt.current, `${s.score.toLocaleString("en-US")} points · ${s.lines} rows · level ${s.level}`, s.pieces) });
      window.setTimeout(() => {
        setResult({ score: s.score, lines: s.lines, level: s.level, best: isBest });
        setPhase("over");
      }, 700);
    },
    [record, session],
  );
  const onEventsRef = useRef(onEvents);
  useEffect(() => {
    onEventsRef.current = onEvents;
  }, [onEvents]);

  const press = useCallback(
    (dir: -1 | 1) => {
      act((s) => move(s, dir));
      heldRef.current = { dir, t: 0, next: DAS };
    },
    [act],
  );
  const release = useCallback((dir: -1 | 1) => {
    if (heldRef.current?.dir === dir) heldRef.current = null;
  }, []);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      const playing = phaseRef.current === "playing";
      if ((e.code === "KeyP" || e.code === "Escape") && (playing || phaseRef.current === "paused")) {
        e.preventDefault();
        togglePause();
        return;
      }
      if (!playing) return;
      const handled = ["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", "Space", "KeyX", "KeyZ", "KeyC", "KeyA", "KeyD", "KeyS", "KeyW", "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight"];
      if (!handled.includes(e.code)) return;
      e.preventDefault();
      if (e.repeat) return;
      const s = stateRef.current;
      switch (e.code) {
        case "ArrowLeft":
        case "KeyA":
          press(-1);
          break;
        case "ArrowRight":
        case "KeyD":
          press(1);
          break;
        case "ArrowDown":
        case "KeyS":
          softKeys.current.add(e.code);
          syncSoft();
          break;
        case "ArrowUp":
        case "KeyX":
        case "KeyW":
          rotate(s, 1);
          break;
        case "KeyZ":
        case "ControlLeft":
        case "ControlRight":
          rotate(s, -1);
          break;
        case "Space":
          hardDrop(s);
          break;
        case "KeyC":
        case "ShiftLeft":
        case "ShiftRight":
          hold(s);
          break;
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") release(-1);
      if (e.code === "ArrowRight" || e.code === "KeyD") release(1);
      if (softKeys.current.delete(e.code)) syncSoft();
    };
    const vis = () => document.hidden && setPhase((p) => (p === "playing" ? "paused" : p));
    const blur = () => {
      heldRef.current = null;
      softKeys.current.clear();
      syncSoft();
    };
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [press, release, syncSoft, togglePause]);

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
        // Auto-repeat for a held left or right.
        const h = heldRef.current;
        if (h) {
          h.t += dt;
          while (h.t >= h.next) {
            h.next += ARR;
            if (!move(s, h.dir)) break;
          }
        }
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
      const paused = phaseRef.current !== "playing";
      fx.update(paused ? 0 : dt);
      renderer.draw(s, fx, palette, now / 1000, !paused && !motionReducedNow());
      if (now - hudAt > 100) {
        hudAt = now;
        setHud((o) => (o.score === s.score && o.lines === s.lines && o.level === s.level ? o : { score: s.score, lines: s.lines, level: s.level }));
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      theme.disconnect();
    };
  }, []);

  // Touch on the well: drag sideways to move, drag down to drop faster, flick down to drop, tap to turn.
  const touch = useRef<{ id: number; x: number; y: number; t: number; moved: number; soft: boolean; used: boolean } | null>(null);
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== "playing") return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    touch.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, soft: false, used: false };
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = touch.current;
    if (!p || p.id !== e.pointerId || phaseRef.current !== "playing") return;
    const cell = rendererRef.current?.cellPx(e.currentTarget.clientWidth) ?? 20;
    const dx = e.clientX - p.x;
    while (Math.abs(dx - p.moved * cell) >= cell) {
      const d = dx > p.moved * cell ? 1 : -1;
      move(stateRef.current, d);
      p.moved += d;
      p.used = true;
    }
    const dy = e.clientY - p.y;
    if (dy > cell * 1.5 && Math.abs(dx) < cell * 1.5 && !p.soft && performance.now() - p.t > 220) {
      p.soft = true;
      p.used = true;
      softKeys.current.add("touch");
      syncSoft();
    }
  };
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = touch.current;
    if (!p || p.id !== e.pointerId) return;
    touch.current = null;
    if (softKeys.current.delete("touch")) syncSoft();
    if (phaseRef.current !== "playing") return;
    const cell = rendererRef.current?.cellPx(e.currentTarget.clientWidth) ?? 20;
    const dy = e.clientY - p.y;
    const dt = performance.now() - p.t;
    if (!p.soft && dy > cell * 2.2 && dt < 260) hardDrop(stateRef.current);
    else if (!p.used && Math.abs(dy) < cell * 0.8 && dt < 300) rotate(stateRef.current, 1);
  };

  return (
    <div ref={fullRef} className={cn("mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7", fs.active && "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background")}>
      <div className={cn("mx-auto w-full", fs.active ? "max-w-[calc((100svh-7rem)*0.857)]" : "max-w-[min(34rem,calc((100svh-11rem)*0.857))]")}>
        <ArcadeHeader slug={SLUG} name="Bamboo Blocks" phase={phase} onTogglePause={togglePause} fs={fs}>
          <Stat label="Score" value={hud.score.toLocaleString("en-US")} big />
          <Stat label="Best" value={Math.max(best, hud.score).toLocaleString("en-US")} />
        </ArcadeHeader>
        <p className="sr-only" aria-live="polite">
          {phase === "over" && result ? `Game over. ${result.score} points, ${result.lines} rows.` : `Level ${hud.level}, ${hud.lines} rows.`}
        </p>
        <div className="relative overflow-hidden rounded-3xl border border-border bg-[var(--bb-bg-bottom)] shadow-clay">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="Bamboo Blocks well"
            className="block aspect-[6/7] w-full touch-none select-none"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          />
          {phase === "menu" && <MenuOverlay title="Bamboo Blocks" text="Turn and slide the falling shapes to fill whole rows. Full rows clear; every ten rows the blocks fall faster." onStart={start} />}
          {phase === "paused" && <PausedOverlay onResume={togglePause} />}
          {phase === "over" && result && (
            <ResultOverlay
              slug={SLUG}
              why={`The well is full · ${result.lines} ${result.lines === 1 ? "row" : "rows"} · level ${result.level}`}
              value={result.score.toLocaleString("en-US")}
              isBest={result.best}
              bestText={`Best: ${best.toLocaleString("en-US")}`}
              onAgain={start}
            />
          )}
        </div>
        <div className="mt-3 hidden gap-2 pointer-coarse:flex" aria-label="Controls">
          <PadButton label="Hold" onDown={() => act(hold)}>
            <Repeat className="size-5" aria-hidden="true" />
          </PadButton>
          <PadButton label="Turn left" onDown={() => act((s) => rotate(s, -1))}>
            <RotateCcw className="size-5" aria-hidden="true" />
          </PadButton>
          <PadButton label="Move left" onDown={() => press(-1)} onUp={() => release(-1)}>
            <ChevronLeft className="size-6" aria-hidden="true" />
          </PadButton>
          <PadButton
            label="Drop faster"
            onDown={() => {
              softKeys.current.add("pad");
              syncSoft();
            }}
            onUp={() => {
              if (softKeys.current.delete("pad")) syncSoft();
            }}
          >
            <ChevronDown className="size-6" aria-hidden="true" />
          </PadButton>
          <PadButton label="Move right" onDown={() => press(1)} onUp={() => release(1)}>
            <ChevronRight className="size-6" aria-hidden="true" />
          </PadButton>
          <PadButton label="Turn right" onDown={() => act((s) => rotate(s, 1))}>
            <RotateCw className="size-5" aria-hidden="true" />
          </PadButton>
          <PadButton label="Drop" onDown={() => act(hardDrop)}>
            <ArrowDownToLine className="size-5" aria-hidden="true" />
          </PadButton>
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          <span className="pointer-coarse:hidden">← → move · ↑ or X turn · Z turn back · ↓ faster · Space drop · C hold · P pause · F full screen</span>
          <span className="hidden pointer-coarse:inline">Drag to move, tap to turn, flick down to drop, or use the buttons</span>
        </p>
      </div>
    </div>
  );
}

function PadButton({ label, onDown, onUp, children }: { label: string; onDown: () => void; onUp?: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      className="flex h-12 flex-1 touch-none select-none items-center justify-center rounded-2xl border border-border bg-card text-foreground shadow-clay active:translate-y-px active:bg-muted"
      onPointerDown={(e) => {
        e.preventDefault();
        onDown();
      }}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerLeave={onUp}
    >
      {children}
    </button>
  );
}

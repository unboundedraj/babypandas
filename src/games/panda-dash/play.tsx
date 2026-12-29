"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Pause, Play, RotateCcw, Trophy } from "lucide-react";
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
import { STEP, newGame, score, step, type DashEvent, type Kind, type State } from "./engine";
import { Effects, Renderer, readPalette, soundFor, type Palette } from "./render";
import { LitRenderer } from "./lit";

const SLUG = "panda-dash";
const newSeed = () => Math.floor(Math.random() * 2 ** 31);
type Phase = "menu" | "playing" | "paused" | "over";
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
const JUMP_KEYS = ["Space", "ArrowUp", "KeyW"];
const DUCK_KEYS = ["ArrowDown", "KeyS"];
const CRASH: Record<Kind, string> = {
  rock: "Tripped on a rock",
  log: "Tripped on a log",
  stumps: "Bumped into the bamboo",
  branch: "Bonked by a branch",
  crow: "Knocked over by a crow",
  bao: "",
};
const pad5 = (n: number) => String(n).padStart(5, "0");

export function PandaDashPlay() {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestScores)[SLUG] ?? 0;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State | null>(null);
  const phaseRef = useRef<Phase>("menu");
  const held = useRef({ jumpKeys: 0, duckKeys: 0, jumpTouch: false, duckTouch: false });
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<Phase>("menu");
  const { ref: fullRef, ...fs } = useFullscreen();
  const [hud, setHud] = useState({ score: 0, ready: true });
  const [result, setResult] = useState<{ score: number; why: string; best: boolean } | null>(null);
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    if (!stateRef.current) stateRef.current = newGame(newSeed());
    if (process.env.NODE_ENV === "development")
      (window as unknown as { __pandaDash?: () => State | null }).__pandaDash = () => stateRef.current;
  }, []);

  const start = useCallback(() => {
    stateRef.current = newGame(newSeed());
    held.current = { jumpKeys: 0, duckKeys: 0, jumpTouch: false, duckTouch: false };
    startedAt.current = Date.now();
    setResult(null);
    setPhase("playing");
  }, []);
  const togglePause = useCallback(() => setPhase((p) => (p === "playing" ? "paused" : p === "paused" ? "playing" : p)), []);

  const onEvents = useCallback(
    (events: DashEvent[]) => {
      const crash = events.find((e) => e.type === "crash");
      if (!crash || crash.type !== "crash") return;
      const s = stateRef.current!;
      const total = score(s);
      const isBest = settings.recordBestScore(SLUG, total);
      setResult({ score: total, why: CRASH[crash.kind], best: isBest });
      window.setTimeout(() => setPhase((p) => (p === "playing" ? "over" : p)), 650);
      void record({
        id: newRecordId(),
        slug: SLUG,
        mode: "solo",
        playedAt: Date.now(),
        players: [{ name: session?.user ? displayName(session.user) : (settings.playerNames.get()[0] ?? "You") }],
        me: 0,
        result: { status: "win", winners: [0] },
        durationMs: Date.now() - startedAt.current,
        variant: `${total.toLocaleString("en-US")} points`,
      });
    },
    [record, session],
  );
  const onEventsRef = useRef(onEvents);
  useEffect(() => {
    onEventsRef.current = onEvents;
  }, [onEvents]);

  // Keys: hold to jump higher, hold to duck.
  useEffect(() => {
    const keys = new Set<string>();
    const sync = () => {
      held.current.jumpKeys = JUMP_KEYS.filter((k) => keys.has(k)).length;
      held.current.duckKeys = DUCK_KEYS.filter((k) => keys.has(k)).length;
    };
    function down(e: KeyboardEvent) {
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "KeyP" || e.code === "Escape") {
        if (phaseRef.current === "playing" || phaseRef.current === "paused") togglePause();
        return;
      }
      if (phaseRef.current !== "playing") return;
      if (![...JUMP_KEYS, ...DUCK_KEYS].includes(e.code)) return;
      e.preventDefault();
      keys.add(e.code);
      sync();
    }
    function up(e: KeyboardEvent) {
      keys.delete(e.code);
      sync();
    }
    const blur = () => {
      keys.clear();
      sync();
    };
    const onHide = () => {
      if (document.hidden) setPhase((p) => (p === "playing" ? "paused" : p));
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [togglePause]);

  // The loop; on the path a press jumps (hold for higher) and a swipe down ducks.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Lit with WebGL 2 where the device has it; the plain 2D look otherwise.
    const renderer = LitRenderer.create(canvas) ?? new Renderer(canvas);
    if (!(renderer instanceof LitRenderer)) canvas.dataset.renderer = "2d";
    const fx = new Effects();
    let palette: Palette = readPalette();
    const fit = () => renderer.resize(canvas.clientWidth || 300);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);
    const theme = new MutationObserver(() => (palette = readPalette()));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    let press: { id: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      if (phaseRef.current !== "playing" || press) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      press = { id: e.pointerId, y: e.clientY };
      held.current.jumpTouch = true;
    };
    const move = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      if (e.clientY - press.y > 24) {
        held.current.jumpTouch = false;
        held.current.duckTouch = true;
      }
    };
    const up = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      press = null;
      held.current.jumpTouch = false;
      held.current.duckTouch = false;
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
        const h = held.current;
        const input = { jump: h.jumpKeys > 0 || h.jumpTouch, duck: h.duckKeys > 0 || h.duckTouch };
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
      if (events.length) {
        fx.consume(events, palette, !motionReducedNow());
        for (const e of events) {
          const name = soundFor(e);
          if (name) playSound(name);
        }
        onEventsRef.current(events);
      }
      const paused = phaseRef.current === "paused";
      fx.update(paused ? 0 : dt);
      renderer.draw(s, fx, palette, now / 1000, !paused && !motionReducedNow());
      if (now - hudAt > 80) {
        hudAt = now;
        const next = { score: score(s), ready: s.phase === "ready" };
        setHud((h) => (h.score === next.score && h.ready === next.ready ? h : next));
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

  const hold = (which: "jumpTouch" | "duckTouch", on: boolean) => {
    held.current[which] = on;
  };

  return (
    <div
      ref={fullRef}
      className={cn(
        "mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7",
        fs.active && "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background",
      )}
    >
      <div className={cn("mx-auto w-full min-w-[280px]", fs.active ? "max-w-[calc((100svh-7rem)*2)]" : "max-w-4xl")}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Link
            href="/games/panda-dash"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Panda Dash
          </Link>
          <div className="flex items-center gap-4">
            <Stat label="Score" value={pad5(hud.score)} big />
            <Stat label="Best" value={pad5(Math.max(best, hud.score))} />
            {(phase === "playing" || phase === "paused") && (
              <Button variant="outline" size="icon-lg" onClick={togglePause} aria-label={phase === "paused" ? "Resume" : "Pause"}>
                {phase === "paused" ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
              </Button>
            )}
            <FullscreenButton fs={fs} />
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {phase === "over" ? `${result?.why ?? "Game over"}. Score ${result?.score ?? 0}.` : ""}
        </p>
        <div className="relative overflow-hidden rounded-3xl border border-border bg-[var(--pd-day-bottom)] shadow-clay">
          <canvas ref={canvasRef} role="img" aria-label="Panda Dash forest path" className="block aspect-[2/1] w-full touch-none select-none" />
          {phase === "playing" && hud.ready && (
            <p className="pointer-events-none absolute inset-x-8 top-[18%] mx-auto max-w-md rounded-2xl bg-card/90 px-4 py-3 text-center text-sm font-bold shadow-clay">
              <span className="pointer-coarse:hidden">Press Space or ↑ to start running.</span>
              <span className="hidden pointer-coarse:inline">Tap the path to start running.</span>
            </p>
          )}
          {phase === "menu" && (
            <Overlay>
              <h1 className="bp-display text-5xl sm:text-6xl">Panda Dash</h1>
              <p className="max-w-sm text-sm text-muted-foreground sm:text-base">
                Run the forest path. Jump the rocks, logs and stumps, duck under low branches, and watch for crows.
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
              <p className="bp-pixel text-sm text-muted-foreground">{result.why}</p>
              <p className="bp-display text-6xl tabular-nums">{result.score.toLocaleString("en-US")}</p>
              {result.best ? (
                <p className="inline-flex items-center gap-1.5 rounded-full bg-highlight px-3 py-1 text-sm font-bold text-highlight-foreground">
                  <Trophy className="size-4" aria-hidden="true" />
                  New best on this device
                </p>
              ) : (
                <p className="text-muted-foreground">Best: {best.toLocaleString("en-US")}</p>
              )}
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="lg" onClick={start} autoFocus>
                  <RotateCcw aria-hidden="true" />
                  Play Again
                </Button>
                <Link href="/games/panda-dash" className={buttonVariants({ variant: "outline", size: "lg" })}>
                  Back to Game
                </Link>
              </div>
            </Overlay>
          )}
        </div>
        {(phase === "playing" || phase === "paused") && (
          <div className="mx-auto mt-4 hidden max-w-sm grid-cols-2 gap-3 pointer-coarse:grid">
            <HoldButton label="Duck" Icon={ArrowDown} onHold={(on) => hold("duckTouch", on)} />
            <HoldButton label="Jump" Icon={ArrowUp} onHold={(on) => hold("jumpTouch", on)} />
          </div>
        )}
        <p className="mt-3 hidden text-center text-sm text-muted-foreground sm:block pointer-coarse:hidden">
          Space, ↑ or W to jump (hold for higher) · ↓ or S to duck · P pause · F full screen
        </p>
      </div>
    </div>
  );
}

function HoldButton({ label, Icon, onHold }: { label: string; Icon: typeof ArrowUp; onHold: (on: boolean) => void }) {
  return (
    <button
      type="button"
      className="flex h-16 items-center justify-center gap-2 rounded-2xl border border-border bg-card text-base font-bold text-foreground shadow-puffy outline-none select-none touch-none transition-[transform,background-color] duration-75 active:scale-95 active:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
      onPointerDown={(e) => {
        e.preventDefault();
        try {
          // Keep getting the release even if the finger slides off the button.
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        } catch {
          // Not every pointer can be captured; holding still works.
        }
        onHold(true);
      }}
      onPointerUp={() => onHold(false)}
      onPointerCancel={() => onHold(false)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onHold(true);
      }}
      onKeyUp={() => onHold(false)}
    >
      <Icon className="size-6" aria-hidden="true" />
      {label}
    </button>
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
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/70 p-6 text-center backdrop-blur-[3px]">
      {children}
    </div>
  );
}

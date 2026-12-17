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
  newGame,
  step,
  type GameEvent,
  type PowerKind,
  type State,
} from "./engine";
import { LEVELS } from "./levels";
import {
  Effects,
  POWER_LOOK,
  Renderer,
  readPalette,
  soundFor,
  type Palette,
} from "./render";

const SLUG = "panda-smash";
const newSeed = () => Math.floor(Math.random() * 2 ** 31);
type Phase = "ready" | "playing" | "paused" | "over";

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

export function PandaSmashPlay() {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestScores)[SLUG] ?? 0;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State | null>(null);
  const phaseRef = useRef<Phase>("ready");
  const keys = useRef({ left: false, right: false, launch: false });
  const pointer = useRef<{ target: number | null; down: boolean }>({
    target: null,
    down: false,
  });
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<Phase>("ready");
  const { ref: fullRef, ...fs } = useFullscreen();
  const [hud, setHud] = useState({
    score: 0,
    lives: 3,
    level: 0,
    loop: 0,
    powers: [] as { kind: PowerKind; left: number }[],
    serving: true,
  });
  const [banner, setBanner] = useState<{
    text: string;
    sub: string;
    key: number;
  } | null>(null);
  const [result, setResult] = useState<{
    score: number;
    best: boolean;
    level: number;
  } | null>(null);
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // A level to look at behind the start screen.
  useEffect(() => {
    if (!stateRef.current) stateRef.current = newGame(newSeed());
  }, []);

  const start = useCallback(() => {
    stateRef.current = newGame(newSeed());
    stateRef.current.events = [];
    startedAt.current = Date.now();
    setResult(null);
    setBanner({ text: "Level 1", sub: LEVELS[0].name, key: Date.now() });
    setPhase("playing");
  }, []);

  const clearBanner = useCallback(() => setBanner(null), []);
  const togglePause = useCallback(
    () =>
      setPhase((p) =>
        p === "playing" ? "paused" : p === "paused" ? "playing" : p,
      ),
    [],
  );

  const onEvents = useCallback(
    (events: GameEvent[]) => {
      for (const e of events) {
        if (e.type === "level" && (e.level > 0 || e.loop > 0)) {
          setBanner({
            text: `Level ${e.level + 1}`,
            sub:
              e.loop > 0
                ? `${LEVELS[e.level].name} · lap ${e.loop + 1}`
                : LEVELS[e.level].name,
            key: Date.now(),
          });
        }
        if (e.type === "over") {
          const s = stateRef.current!;
          const isBest = settings.recordBestScore(SLUG, s.score);
          setResult({
            score: s.score,
            best: isBest,
            level: s.level + 1 + s.loop * LEVELS.length,
          });
          setPhase("over");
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
            variant: `Level ${s.level + 1 + s.loop * LEVELS.length} · ${s.score.toLocaleString("en-US")} points`,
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
    const map: Record<string, "left" | "right" | "launch"> = {
      ArrowLeft: "left",
      KeyA: "left",
      ArrowRight: "right",
      KeyD: "right",
      Space: "launch",
      ArrowUp: "launch",
      KeyW: "launch",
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
      if (c !== "launch") pointer.current.target = null;
    }
    function up(e: KeyboardEvent) {
      const c = map[e.code];
      if (c) keys.current[c] = false;
    }
    const blur = () =>
      (keys.current = { left: false, right: false, launch: false });
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [togglePause]);

  // Pause when the tab is hidden.
  useEffect(() => {
    const onHide = () => {
      if (document.hidden) setPhase((p) => (p === "playing" ? "paused" : p));
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  // The loop.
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

    const toField = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return renderer.toField(e.clientX - r.left);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === "mouse" || pointer.current.down)
        pointer.current.target = toField(e);
    };
    const press = (e: PointerEvent) => {
      if (phaseRef.current !== "playing") return;
      canvas.setPointerCapture(e.pointerId);
      pointer.current = { target: toField(e), down: true };
    };
    const release = () => (pointer.current.down = false);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerdown", press);
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);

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
      const playing =
        phaseRef.current === "playing" || phaseRef.current === "over";
      if (playing) {
        acc += dt;
        const input = {
          ...NO_INPUT,
          target: pointer.current.target,
          left: keys.current.left,
          right: keys.current.right,
          launch: keys.current.launch || pointer.current.down,
        };
        let n = 0;
        while (acc >= STEP && n < 16) {
          step(s, input);
          acc -= STEP;
          n++;
        }
        if (n === 16) acc = 0;
      } else acc = 0;
      const events = s.events;
      s.events = [];
      if (events.length && phaseRef.current !== "ready") {
        fx.consume(events, s, palette, !motionReducedNow());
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
      fx.update(phaseRef.current === "paused" ? 0 : dt);
      renderer.draw(
        s,
        fx,
        palette,
        now / 1000,
        phaseRef.current === "paused" ? 0 : dt,
        !motionReducedNow() || playing,
      );
      if (now - hudAt > 100 && phaseRef.current !== "ready") {
        hudAt = now;
        const powers = (["wide", "slow", "sticky"] as const)
          .filter((k) => s.timers[k] > 0)
          .map((k) => ({ kind: k as PowerKind, left: Math.ceil(s.timers[k]) }));
        const serving = s.balls.some((b) => b.stuck) && s.phase === "play";
        setHud((h) =>
          h.score === s.score &&
          h.lives === s.lives &&
          h.level === s.level &&
          h.loop === s.loop &&
          h.serving === serving &&
          JSON.stringify(h.powers) === JSON.stringify(powers)
            ? h
            : {
                score: s.score,
                lives: s.lives,
                level: s.level,
                loop: s.loop,
                powers,
                serving,
              },
        );
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      theme.disconnect();
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerdown", press);
      canvas.removeEventListener("pointerup", release);
      canvas.removeEventListener("pointercancel", release);
    };
  }, []);

  const levelNo = hud.level + 1 + hud.loop * LEVELS.length;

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
            ? "max-w-[calc((100svh-7rem)*0.8)]"
            : "max-w-[calc((100svh-12rem)*0.8)]",
        )}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Link
            href="/games/panda-smash"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Panda Smash
          </Link>
          <div className="flex items-center gap-4">
            <Stat label="Score" value={hud.score.toLocaleString("en-US")} big />
            <Stat
              label="Best"
              value={Math.max(best, hud.score).toLocaleString("en-US")}
            />
            <Stat label="Level" value={String(levelNo)} />
            <div className="flex flex-col items-start">
              <span className="bp-pixel text-[10px] text-muted-foreground">
                Lives
              </span>
              <span
                className="flex h-7 items-center gap-0.5"
                aria-label={`${hud.lives} lives`}
              >
                {Array.from({ length: Math.min(hud.lives, 7) }, (_, i) => (
                  <PandaHead key={i} className="size-5" />
                ))}
              </span>
            </div>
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
            ? `Game over. Score ${result?.score ?? 0}.`
            : `Level ${levelNo}. Score ${hud.score}. ${hud.lives} lives.`}
        </p>

        <div className="relative overflow-hidden rounded-3xl border border-border bg-[var(--ps-sky-bottom)] shadow-clay">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="Panda Smash play field"
            className="block aspect-[4/5] w-full cursor-none touch-none select-none"
          />
          {hud.powers.length > 0 && phase === "playing" && (
            <div className="pointer-events-none absolute top-2 left-2 flex flex-wrap gap-1.5">
              {hud.powers.map((p) => (
                <span
                  key={p.kind}
                  className="rounded-full bg-card/90 px-2.5 py-1 text-xs font-bold shadow-clay"
                >
                  {POWER_LOOK[p.kind].label} · {p.left}s
                </span>
              ))}
            </div>
          )}
          {phase === "playing" && hud.serving && !banner && (
            <p className="pointer-events-none absolute inset-x-0 bottom-[16%] text-center text-sm font-bold text-[var(--ps-text)] opacity-80">
              Tap, click or press Space to launch
            </p>
          )}
          {banner && phase === "playing" && (
            <LevelBanner
              key={banner.key}
              text={banner.text}
              sub={banner.sub}
              onDone={clearBanner}
            />
          )}
          {phase === "ready" && (
            <Overlay>
              <PandaHead className="size-16" />
              <h1 className="bp-display text-5xl sm:text-6xl">Panda Smash</h1>
              <p className="hidden max-w-xs text-muted-foreground sm:block">
                Bounce the panda ball off your bamboo, break every brick, and
                catch the gifts that fall. 15 levels.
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
                Game over · level {result.level}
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
                  href="/games/panda-smash"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "lg" }),
                  )}
                >
                  Back to Game
                </Link>
              </div>
            </Overlay>
          )}
        </div>
        <p className="mt-3 hidden text-center text-sm text-muted-foreground sm:block pointer-coarse:hidden">
          Move the mouse or ← → to steer · click or Space to launch · P pause · F full screen
        </p>
        <p className="mt-3 hidden text-center text-sm text-muted-foreground pointer-coarse:block">
          Drag anywhere on the field to steer · tap to launch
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

function LevelBanner({
  text,
  sub,
  onDone,
}: {
  text: string;
  sub: string;
  onDone: () => void;
}) {
  useEffect(() => {
    const t = window.setTimeout(onDone, 1800);
    return () => window.clearTimeout(t);
  }, [onDone]);
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-[44%] flex flex-col items-center gap-1"
      aria-hidden="true"
    >
      <p className="bp-ps-banner bp-display text-5xl text-[var(--ps-text)]">
        {text}
      </p>
      <p className="bp-ps-banner text-sm font-bold text-[var(--ps-text)] opacity-80">
        {sub}
      </p>
    </div>
  );
}

/** A small panda head (lives, start screen). */
export function PandaHead({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 36" className={className} aria-hidden="true">
      <circle cx="9" cy="9" r="6.5" className="fill-[var(--ps-ink)]" />
      <circle cx="31" cy="9" r="6.5" className="fill-[var(--ps-ink)]" />
      <ellipse
        cx="20"
        cy="20"
        rx="16"
        ry="14"
        strokeWidth="1.5"
        className="fill-[var(--ps-fur)] stroke-[var(--ps-ink)]"
      />
      <ellipse
        cx="13.5"
        cy="19"
        rx="4"
        ry="5.2"
        transform="rotate(-25 13.5 19)"
        className="fill-[var(--ps-ink)]"
      />
      <ellipse
        cx="26.5"
        cy="19"
        rx="4"
        ry="5.2"
        transform="rotate(25 26.5 19)"
        className="fill-[var(--ps-ink)]"
      />
      <circle cx="14" cy="18.5" r="1.6" className="fill-white" />
      <circle cx="26" cy="18.5" r="1.6" className="fill-white" />
      <ellipse
        cx="20"
        cy="25"
        rx="2.4"
        ry="1.6"
        className="fill-[var(--ps-ink)]"
      />
    </svg>
  );
}

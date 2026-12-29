"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Pause, Play, RotateCcw } from "lucide-react";
import { FullscreenButton, useFullscreen } from "@/components/game/fullscreen";
import { Button, buttonVariants } from "@/components/ui/button";
import { useRecordGame } from "@/hooks/use-record-game";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { motionReducedNow } from "@/lib/motion";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import { botInput, newBotMemory, type BotLevel } from "./bot";
import { IDLE, STEP, TARGETS, newGame, step, type Input, type Seat, type State, type Target, type TankEvent } from "./engine";
import { TankPad } from "./pad";
import { Effects, Renderer, readPalette, soundFor, type Palette } from "./render";

const SLUG = "panda-tanks";
const COLORS: [string, string] = ["player-1", "player-2"];
const LEVELS: BotLevel[] = ["easy", "medium", "hard"];
type Phase = "menu" | "playing" | "paused" | "over";
const newSeed = () => Math.floor(Math.random() * 2 ** 31);
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

/** Keyboard layouts: against the bot either set drives; side by side, WASD + Space is the left player and arrows + Enter the right. */
export const KEYS = {
  p0: { up: ["KeyW"], down: ["KeyS"], left: ["KeyA"], right: ["KeyD"], fire: ["Space"] },
  p1: { up: ["ArrowUp"], down: ["ArrowDown"], left: ["ArrowLeft"], right: ["ArrowRight"], fire: ["Enter", "NumpadEnter", "Slash", "Period"] },
} as const;
const ALL_KEYS: string[] = Object.values(KEYS).flatMap((m) => Object.values(m).flat());

export function readKeys(down: Set<string>, which: "p0" | "p1" | "any"): Input {
  const maps = which === "any" ? [KEYS.p0, KEYS.p1] : [KEYS[which]];
  const on = (k: keyof Input) => maps.some((m) => m[k].some((c) => down.has(c)));
  return { up: on("up"), down: on("down"), left: on("left"), right: on("right"), fire: on("fire") };
}
export const merge = (a: Input, b: Input): Input => ({ up: a.up || b.up, down: a.down || b.down, left: a.left || b.left, right: a.right || b.right, fire: a.fire || b.fire });

export function PandaTanksPlay() {
  const p = useSearchParams();
  const mode = p.get("mode") === "local" ? "local" : "bot";
  const level: BotLevel = LEVELS.includes(p.get("level") as BotLevel) ? (p.get("level") as BotLevel) : "medium";
  const t = Number(p.get("target"));
  const target: Target = (TARGETS as readonly number[]).includes(t) ? (t as Target) : 5;
  const names = p.getAll("name").map((n) => n.trim().slice(0, 20));
  const a = names[0] || (mode === "local" ? "Player 1" : "You");
  const b = mode === "bot" ? "Panda Bot" : names[1] || "Player 2";
  return <Game key={`${mode}-${level}-${target}`} mode={mode} level={level} target={target} names={[a, b]} />;
}

export function Banner({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p key={text} className="bp-tk-banner pointer-events-none absolute inset-x-0 top-[38%] mx-auto w-fit rounded-full bg-card/92 px-5 py-2 text-lg font-black shadow-clay">
      {text}
    </p>
  );
}

export function Scoreboard({ names, scores, target }: { names: [string, string]; scores: [number, number]; target: number }) {
  const dot = ["bg-player-1", "bg-player-2"];
  return (
    <div className="flex items-center gap-4">
      {[0, 1].map((i) => (
        <div key={i} className={cn("flex items-center gap-2", i === 1 && "flex-row-reverse text-right")}>
          <span className={cn("size-3 rounded-full", dot[i])} aria-hidden="true" />
          <div className="flex flex-col">
            <span className="max-w-[9rem] truncate text-sm font-bold">{names[i]}</span>
            <span className="text-2xl font-black tabular-nums leading-none">{scores[i]}</span>
          </div>
        </div>
      ))}
      <span className="bp-pixel order-first hidden text-[10px] text-muted-foreground sm:order-none sm:inline">First to {target}</span>
    </div>
  );
}

function Game({ mode, level, target, names }: { mode: "local" | "bot"; level: BotLevel; target: Target; names: [string, string] }) {
  const record = useRecordGame();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State | null>(null);
  const phaseRef = useRef<Phase>("menu");
  const touch = useRef<[Input, Input]>([{ ...IDLE }, { ...IDLE }]);
  const bot = useRef(newBotMemory(1));
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<Phase>("menu");
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [banner, setBanner] = useState<string | null>(null);
  const [winner, setWinner] = useState<Seat | null>(null);
  const { ref: fullRef, ...fs } = useFullscreen();
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const start = useCallback(() => {
    const seed = newSeed();
    stateRef.current = newGame(seed, target);
    bot.current = newBotMemory(seed ^ 0x9e37);
    startedAt.current = Date.now();
    setScores([0, 0]);
    setWinner(null);
    setBanner("Round 1");
    setPhase("playing");
  }, [target]);
  const togglePause = useCallback(() => setPhase((p) => (p === "playing" ? "paused" : p === "paused" ? "playing" : p)), []);

  const onEvents = useCallback(
    (events: TankEvent[], s: State) => {
      for (const e of events) {
        if (e.type === "round") {
          setScores([s.scores[0], s.scores[1]]);
          if (s.phase !== "over") setBanner(e.winner === null ? "Both hit: no point" : `${names[e.winner]} scores`);
        }
        if (e.type === "over") {
          setWinner(e.winner);
          setPhase("over");
          void record({
            id: newRecordId(),
            slug: SLUG,
            mode,
            playedAt: Date.now(),
            players: [{ name: names[0] }, mode === "bot" ? { name: names[1], bot: level } : { name: names[1] }],
            me: 0,
            result: { status: "win", winners: [e.winner] },
            durationMs: Date.now() - startedAt.current,
            variant: `First to ${target}`,
          });
        }
      }
    },
    [level, mode, names, record, target],
  );
  const onEventsRef = useRef(onEvents);
  useEffect(() => {
    onEventsRef.current = onEvents;
  }, [onEvents]);
  // New round banners.
  const lastRound = useRef(1);

  // Keys.
  const down = useRef(new Set<string>());
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      if ((e.code === "KeyP" || e.code === "Escape") && (phaseRef.current === "playing" || phaseRef.current === "paused")) {
        e.preventDefault();
        togglePause();
        return;
      }
      if (ALL_KEYS.includes(e.code) && phaseRef.current === "playing") {
        e.preventDefault();
        down.current.add(e.code);
      }
    };
    const ku = (e: KeyboardEvent) => down.current.delete(e.code);
    const blur = () => down.current.clear();
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", blur);
    };
  }, [togglePause]);
  // Pause when the tab is hidden.
  useEffect(() => {
    const vis = () => document.hidden && setPhase((p) => (p === "playing" ? "paused" : p));
    document.addEventListener("visibilitychange", vis);
    return () => document.removeEventListener("visibilitychange", vis);
  }, []);
  useEffect(() => {
    if (!banner) return;
    const id = window.setTimeout(() => setBanner(null), 1300);
    return () => window.clearTimeout(id);
  }, [banner]);

  // The loop.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new Renderer(canvas);
    const fx = new Effects();
    let palette: Palette = readPalette(COLORS);
    const fit = () => renderer.resize(canvas.clientWidth || 300);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    const theme = new MutationObserver(() => (palette = readPalette(COLORS)));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    if (!stateRef.current) stateRef.current = newGame(1, target);
    if (process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_TEST_HOOKS === "1") (window as unknown as { __pandaTanks?: () => State | null }).__pandaTanks = () => stateRef.current;
    let frame = 0;
    let last = performance.now();
    let acc = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = stateRef.current!;
      if (phaseRef.current === "playing") {
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 8) {
          const keys = down.current;
          const p0 = merge(readKeys(keys, mode === "bot" ? "any" : "p0"), touch.current[0]);
          const p1 = mode === "bot" ? botInput(s, 1, level, bot.current) : merge(readKeys(keys, "p1"), touch.current[1]);
          step(s, [p0, p1]);
          acc -= STEP;
          n++;
        }
        if (n === 8) acc = 0;
      } else acc = 0;
      if (s.round !== lastRound.current) {
        lastRound.current = s.round;
        fx.clear();
        setBanner(`Round ${s.round}`);
      }
      const events = s.events;
      s.events = [];
      if (events.length) {
        fx.consume(events, palette, !motionReducedNow());
        for (const e of events) {
          const name = soundFor(e);
          if (name) playSound(name);
        }
        onEventsRef.current(events, s);
      }
      const paused = phaseRef.current !== "playing";
      fx.track(s);
      fx.update(paused ? 0 : dt);
      renderer.draw(s, fx, palette, now / 1000, !paused && !motionReducedNow());
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      theme.disconnect();
    };
  }, [level, mode, target]);

  const setTouch = useCallback(
    (seat: Seat) => (key: keyof Input, on: boolean) => {
      const t = touch.current;
      t[seat] = { ...t[seat], [key]: on };
    },
    [],
  );
  useEffect(() => {
    if (phase !== "playing") touch.current = [{ ...IDLE }, { ...IDLE }];
  }, [phase]);
  useEffect(() => {
    lastRound.current = 1;
  }, [phase]);

  return (
    <div ref={fullRef} className={cn("mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7", fs.active && "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background")}>
      <div className={cn("mx-auto w-full min-w-[280px]", fs.active ? "max-w-[calc((100svh-7rem)*1.6)]" : "max-w-5xl")}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Link href="/games/panda-tanks" className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Panda Tanks
          </Link>
          <Scoreboard names={names} scores={scores} target={target} />
          <div className="flex items-center gap-2">
            {(phase === "playing" || phase === "paused") && (
              <Button variant="outline" size="icon-lg" onClick={togglePause} aria-label={phase === "paused" ? "Resume" : "Pause"}>
                {phase === "paused" ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
              </Button>
            )}
            <FullscreenButton fs={fs} />
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {phase === "over" && winner !== null ? `${names[winner]} wins ${scores[winner]} to ${scores[winner === 0 ? 1 : 0]}.` : banner ?? ""}
        </p>
        <div className="relative overflow-hidden rounded-3xl border border-border bg-[var(--tk-floor)] shadow-clay">
          <canvas ref={canvasRef} role="img" aria-label="Panda Tanks courtyard" className="block aspect-[8/5] w-full touch-none select-none" />
          {phase === "playing" && <Banner text={banner} />}
          {phase === "menu" && (
            <Overlay>
              <h1 className="bp-display text-5xl sm:text-6xl">Panda Tanks</h1>
              <p className="max-w-md text-sm text-muted-foreground sm:text-base">
                Shells bounce off the walls, so aim off them, and mind your own. First to {target} hits wins.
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
          {phase === "over" && winner !== null && (
            <Overlay>
              <p className="bp-pixel text-sm text-muted-foreground">Match over</p>
              <p className="bp-display text-5xl sm:text-6xl">{names[winner]} wins</p>
              <p className="text-xl font-black tabular-nums">
                {scores[0]} – {scores[1]}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="lg" onClick={start} autoFocus>
                  <RotateCcw aria-hidden="true" />
                  Play Again
                </Button>
                <Link href="/games/panda-tanks" className={buttonVariants({ variant: "outline", size: "lg" })}>
                  Back to Game
                </Link>
              </div>
            </Overlay>
          )}
        </div>
        {(phase === "playing" || phase === "paused") && (
          <div className={cn("mx-auto mt-4 hidden gap-4 pointer-coarse:grid", mode === "local" ? "max-w-3xl grid-cols-1 sm:grid-cols-2" : "max-w-sm grid-cols-1")}>
            {(mode === "local" ? [0, 1] : [0]).map((seat) => (
              <div key={seat} className="space-y-1.5">
                {mode === "local" && (
                  <p className="flex items-center gap-1.5 text-sm font-bold">
                    <span className={cn("size-2.5 rounded-full", seat === 0 ? "bg-player-1" : "bg-player-2")} aria-hidden="true" />
                    {names[seat]}
                  </p>
                )}
                <TankPad label={names[seat]} onChange={setTouch(seat as Seat)} flip={seat === 1} />
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 hidden text-center text-sm text-muted-foreground sm:block pointer-coarse:hidden">
          {mode === "local"
            ? `${names[0]}: W A S D to drive, Space to fire · ${names[1]}: arrow keys, Enter to fire · P pause · F full screen`
            : "Arrow keys or W A S D to drive · Space or Enter to fire · P pause · F full screen"}
        </p>
      </div>
    </div>
  );
}

export function Overlay({ children }: { children: React.ReactNode }) {
  return <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/70 p-6 text-center backdrop-blur-[3px]">{children}</div>;
}

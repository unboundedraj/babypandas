"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArcadeHeader, MenuOverlay, PausedOverlay, ResultOverlay, type ArcadePhase } from "@/components/game/arcade-ui";
import { useFullscreen } from "@/components/game/fullscreen";
import { celebrate } from "@/hooks/use-game-controller";
import { useRecordGame } from "@/hooks/use-record-game";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { motionReducedNow } from "@/lib/motion";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import { H, STEP, TARGETS, aim, botAim, newGame, step, type BotLevel, type PuckEvent, type Seat, type State, type Target } from "./engine";
import { Effects, Renderer, readPalette, soundFor, type Palette } from "./render";

const SLUG = "panda-puck";
const LEVELS: BotLevel[] = ["easy", "medium", "hard"];
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
const KEYS: Record<string, [Seat | "any", number, number]> = {
  ArrowLeft: [0, -1, 0],
  ArrowRight: [0, 1, 0],
  ArrowUp: [0, 0, -1],
  ArrowDown: [0, 0, 1],
  KeyA: [1, -1, 0],
  KeyD: [1, 1, 0],
  KeyW: [1, 0, -1],
  KeyS: [1, 0, 1],
};

export function PandaPuckPlay() {
  const p = useSearchParams();
  const mode = p.get("mode") === "local" ? "local" : "bot";
  const level: BotLevel = LEVELS.includes(p.get("level") as BotLevel) ? (p.get("level") as BotLevel) : "medium";
  const t = Number(p.get("target"));
  const target: Target = (TARGETS as readonly number[]).includes(t) ? (t as Target) : 7;
  const names = p.getAll("name").map((n) => n.trim().slice(0, 20));
  const a = names[0] || (mode === "local" ? "Player 1" : "You");
  const b = mode === "bot" ? "Panda Bot" : names[1] || "Player 2";
  return <Game key={`${mode}-${level}-${target}`} mode={mode} level={level} target={target} names={[a, b]} />;
}

function Game({ mode, level, target, names }: { mode: "local" | "bot"; level: BotLevel; target: Target; names: [string, string] }) {
  const record = useRecordGame();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State>(newGame(target));
  const phaseRef = useRef<ArcadePhase>("menu");
  const startedAt = useRef(0);
  const keys = useRef(new Set<string>());
  const [phase, setPhase] = useState<ArcadePhase>("menu");
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [winner, setWinner] = useState<Seat | null>(null);
  const { ref: fullRef, ...fs } = useFullscreen();
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    if (process.env.NODE_ENV === "development") (window as unknown as { __pandaPuck?: () => State }).__pandaPuck = () => stateRef.current;
  }, []);

  const start = useCallback(() => {
    stateRef.current = newGame(target, 0);
    startedAt.current = Date.now();
    setScores([0, 0]);
    setWinner(null);
    setPhase("playing");
  }, [target]);
  const togglePause = useCallback(() => setPhase((q) => (q === "playing" ? "paused" : q === "paused" ? "playing" : q)), []);

  const onEvents = useCallback(
    (events: PuckEvent[], s: State) => {
      for (const e of events) {
        if (e.type === "goal") setScores([s.scores[0], s.scores[1]]);
        if (e.type === "over") {
          setWinner(e.winner);
          if (mode === "bot" ? e.winner === 0 : true) celebrate(["#3b82f6", "#ec4899"]);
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
          window.setTimeout(() => setPhase("over"), 700);
        }
      }
    },
    [level, mode, names, record, target],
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
      if (KEYS[e.code] && phaseRef.current === "playing") {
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
    // Pointers: against the bot any pointer drives your mallet; side by side, each half of the table drives its own.
    const owner = new Map<number, Seat>();
    const point = (e: PointerEvent) => {
      if (phaseRef.current !== "playing") return;
      const [x, y] = renderer.toTable(e.clientX, e.clientY);
      let seat = owner.get(e.pointerId);
      if (seat === undefined) {
        seat = mode === "bot" ? 0 : y > H / 2 ? 0 : 1;
        if (e.type === "pointerdown" || e.pointerType === "mouse") owner.set(e.pointerId, seat);
      }
      aim(stateRef.current, seat, x, y);
    };
    const down = (e: PointerEvent) => {
      e.preventDefault();
      owner.delete(e.pointerId);
      point(e);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") owner.delete(e.pointerId);
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", point);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    let frame = 0;
    let last = performance.now();
    let acc = 0;
    let wobble = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      if (phaseRef.current === "playing") {
        // Keys nudge the mallets' aims.
        for (const code of keys.current) {
          const [who, dx, dy] = KEYS[code];
          const seat = (mode === "bot" ? 0 : who) as Seat;
          const m = s.mallets[seat];
          aim(s, seat, m.tx + dx * 520 * dt, m.ty + dy * 520 * dt);
        }
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 6) {
          if (mode === "bot") {
            wobble = Math.sin(s.time * 0.7) * 0.8;
            botAim(s, level, wobble);
          }
          step(s);
          acc -= STEP;
          n++;
        }
        if (n === 6) acc = 0;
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
      fx.update(phaseRef.current === "playing" ? dt : 0, s);
      renderer.draw(s, fx, palette);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      theme.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", point);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
    };
  }, [level, mode]);

  const aspect = `${Renderer.FULL_W}/${Renderer.FULL_H}`;
  return (
    <div ref={fullRef} className={cn("mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7", fs.active && "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background")}>
      <div className={cn("mx-auto w-full", fs.active ? "max-w-[calc((100svh-7rem)*0.629)]" : "max-w-[min(26rem,calc((100svh-11rem)*0.629))]")}>
        <ArcadeHeader slug={SLUG} name="Panda Puck" phase={phase} onTogglePause={togglePause} fs={fs}>
          <div className="flex items-center gap-3 text-sm font-bold">
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-player-1" aria-hidden="true" />
              {names[0]} <span className="text-lg font-black tabular-nums">{scores[0]}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-player-2" aria-hidden="true" />
              {names[1]} <span className="text-lg font-black tabular-nums">{scores[1]}</span>
            </span>
          </div>
        </ArcadeHeader>
        <p className="sr-only" aria-live="polite">
          {phase === "over" && winner !== null ? `${names[winner] === "You" ? "You win" : `${names[winner]} wins`} ${scores[winner]} to ${scores[1 - winner]}.` : `${names[0]} ${scores[0]}, ${names[1]} ${scores[1]}.`}
        </p>
        <div className="relative overflow-hidden rounded-[2rem] shadow-clay">
          <canvas ref={canvasRef} role="img" aria-label="Panda Puck table" className="block w-full touch-none select-none" style={{ aspectRatio: aspect }} />
          {phase === "menu" && (
            <MenuOverlay
              title="Panda Puck"
              text={mode === "bot" ? `Move your mallet in the bottom half and knock the puck into the top goal. First to ${target} wins.` : `Each player holds the mallet in their half. First to ${target} wins.`}
              onStart={start}
            />
          )}
          {phase === "paused" && <PausedOverlay onResume={togglePause} />}
          {phase === "over" && winner !== null && (
            <ResultOverlay slug={SLUG} why="Match over" value={names[winner] === "You" ? "You win" : `${names[winner]} wins`} isBest={false} bestText={`${scores[0]} – ${scores[1]}`} onAgain={start} />
          )}
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          {mode === "bot" ? (
            <>
              <span className="pointer-coarse:hidden">Move the mouse or use the arrow keys · P pause · F full screen</span>
              <span className="hidden pointer-coarse:inline">Drag your mallet in the bottom half</span>
            </>
          ) : (
            <>
              <span className="pointer-coarse:hidden">
                {names[0]}: mouse or arrow keys (bottom) · {names[1]}: W A S D (top)
              </span>
              <span className="hidden pointer-coarse:inline">Each player drags in their own half</span>
            </>
          )}
        </p>
      </div>
    </div>
  );
}


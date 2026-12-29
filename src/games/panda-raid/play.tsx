"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Bomb, Crosshair, Flag, RotateCcw, Shield, Swords } from "lucide-react";
import { Overlay } from "@/components/game/arcade-ui";
import { FullscreenButton, useFullscreen } from "@/components/game/fullscreen";
import { Button, buttonVariants } from "@/components/ui/button";
import { celebrate } from "@/hooks/use-game-controller";
import { useRecordGame } from "@/hooks/use-record-game";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { displayName, useSession } from "@/lib/auth-client";
import { motionReducedNow } from "@/lib/motion";
import { settings } from "@/lib/settings";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import { BATTLE_TIME, LEVEL_COUNT, STEP, TROOPS, TROOP_ORDER, armyFor, deploy, newBattle, step, surrender, type RaidEvent, type State, type TroopKind } from "./engine";
import { Effects, Renderer, readPalette, soundFor, type Palette } from "./render";

const SLUG = "panda-raid";
export const starKey = (level: number) => `${SLUG}-${level}`;

export function Stars({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn("tracking-tight", className)} aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < n ? "text-[var(--pr-gold)]" : "text-muted-foreground/40"} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  );
}

const TROOP_ICON: Record<TroopKind, typeof Swords> = { warrior: Swords, archer: Crosshair, giant: Shield, firecracker: Bomb };

export function PandaRaidPlay() {
  const p = useSearchParams();
  const n = Number(p.get("level"));
  const level = Number.isInteger(n) && n >= 1 && n <= LEVEL_COUNT ? n : 1;
  return <Battle key={level} level={level} />;
}

function Battle({ level }: { level: number }) {
  const record = useRecordGame();
  const { data: session } = useSession();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const stateRef = useRef<State>(newBattle(level));
  const [selected, setSelected] = useState<TroopKind>("warrior");
  const selectedRef = useRef<TroopKind>("warrior");
  const [hud, setHud] = useState(() => ({ stars: 0, percent: 0, time: 0, army: armyFor(level), phase: "ready" as State["phase"] }));
  const [result, setResult] = useState<{ stars: number; percent: number; best: number } | null>(null);
  const startedAt = useRef(0);
  const { ref: fullRef, ...fs } = useFullscreen();
  useWakeLock(hud.phase === "battle");

  useEffect(() => {
    selectedRef.current = selected;
    if (rendererRef.current) rendererRef.current.selected = selected;
  }, [selected]);
  useEffect(() => {
    if (process.env.NODE_ENV === "development") (window as unknown as { __pandaRaid?: () => State }).__pandaRaid = () => stateRef.current;
  }, []);

  const restart = useCallback(() => {
    stateRef.current = newBattle(level);
    setResult(null);
    setSelected("warrior");
  }, [level]);

  const onEvents = useCallback(
    (events: RaidEvent[]) => {
      const end = events.find((e) => e.type === "end");
      if (!end || end.type !== "end") return;
      const prev = settings.bestScores.get()[starKey(level)] ?? 0;
      if (end.stars > prev) settings.bestScores.set((all) => ({ ...all, [starKey(level)]: end.stars }));
      if (end.stars === 3) celebrate(["#f2c14e", "#e0463c"]);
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
        variant: `Fort ${level} · ${end.stars}★ · ${end.percent}%`,
      });
      window.setTimeout(() => setResult({ stars: end.stars, percent: end.percent, best: Math.max(prev, end.stars) }), 900);
    },
    [level, record, session],
  );
  const onEventsRef = useRef(onEvents);
  useEffect(() => {
    onEventsRef.current = onEvents;
  }, [onEvents]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new Renderer(canvas);
    renderer.selected = selectedRef.current;
    rendererRef.current = renderer;
    const fx = new Effects();
    let palette: Palette = readPalette();
    const fit = () => renderer.resize(canvas.clientWidth || 300);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    const theme = new MutationObserver(() => (palette = readPalette()));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    // Tap to drop a troop; hold and drag to keep dropping.
    let holding: number | null = null;
    let lastDrop = 0;
    const dropAt = (e: PointerEvent) => {
      const s = stateRef.current;
      if (s.phase === "over") return;
      const [x, y] = renderer.toField(e.clientX, e.clientY);
      const kind = selectedRef.current;
      if (deploy(s, kind, x, y)) {
        if (!startedAt.current) startedAt.current = Date.now();
        lastDrop = performance.now();
        if (s.army[kind] === 0) {
          const next = TROOP_ORDER.find((k) => s.army[k] > 0);
          if (next) {
            selectedRef.current = next;
            renderer.selected = next;
            setSelected(next);
          }
        }
      }
    };
    const down = (e: PointerEvent) => {
      e.preventDefault();
      holding = e.pointerId;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Dropping still works.
      }
      dropAt(e);
    };
    const move = (e: PointerEvent) => {
      if (holding === e.pointerId && performance.now() - lastDrop > 130) dropAt(e);
    };
    const up = (e: PointerEvent) => {
      if (holding === e.pointerId) holding = null;
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    let frame = 0;
    let last = performance.now();
    let acc = 0;
    let hudAt = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      if (!document.hidden) {
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 6) {
          step(s);
          acc -= STEP;
          n++;
        }
        if (n === 6) acc = 0;
      }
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
      fx.update(dt);
      renderer.draw(s, fx, palette, now / 1000);
      if (now - hudAt > 120) {
        hudAt = now;
        setHud({ stars: s.stars, percent: s.percent, time: s.time, army: { ...s.army }, phase: s.phase });
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      theme.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
    };
  }, []);

  const left = Math.max(0, BATTLE_TIME - hud.time);
  const clock = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}`;
  return (
    <div ref={fullRef} className={cn("mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7", fs.active && "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background")}>
      <div className={cn("mx-auto w-full", fs.active ? "max-w-[calc(100svh-12rem)]" : "max-w-[min(40rem,calc(100svh-16rem))]")}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Link href={`/games/${SLUG}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Fort {level}
          </Link>
          <div className="flex items-center gap-4">
            <Stars n={hud.stars} className="text-2xl" />
            <span className="text-xl font-black tabular-nums">{hud.percent}%</span>
            <span className="font-black tabular-nums text-muted-foreground">{hud.phase === "ready" ? "Ready" : clock}</span>
            {hud.phase === "battle" && (
              <Button variant="outline" size="lg" onClick={() => surrender(stateRef.current)}>
                <Flag aria-hidden="true" />
                End Battle
              </Button>
            )}
            <FullscreenButton fs={fs} />
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {result ? `Battle over: ${result.stars} stars, ${result.percent} percent destroyed.` : `${hud.percent} percent destroyed.`}
        </p>
        <div className="relative overflow-hidden rounded-3xl border border-border shadow-clay">
          <canvas ref={canvasRef} role="img" aria-label={`Fort ${level}: tap around the fort to deploy troops`} className="block aspect-square w-full touch-none select-none" />
          {hud.phase === "ready" && !result && (
            <p className="pointer-events-none absolute inset-x-6 top-4 mx-auto max-w-sm rounded-2xl bg-card/90 px-4 py-2.5 text-center text-sm font-bold shadow-clay">Pick a troop below, then tap outside the red area to deploy.</p>
          )}
          {result && (
            <Overlay>
              <p className="bp-pixel text-sm text-muted-foreground">{result.stars > 0 ? "Victory" : "Defeat"}</p>
              <Stars n={result.stars} className="text-5xl" />
              <p className="text-2xl font-black tabular-nums">{result.percent}% destroyed</p>
              <div className="flex flex-wrap justify-center gap-2">
                {result.stars > 0 && level < LEVEL_COUNT && (
                  <Link href={`/play/${SLUG}?level=${level + 1}`} className={buttonVariants({ size: "lg" })}>
                    Next Fort
                    <ArrowRight aria-hidden="true" />
                  </Link>
                )}
                <Button size="lg" variant={result.stars > 0 ? "outline" : "default"} onClick={restart} autoFocus>
                  <RotateCcw aria-hidden="true" />
                  Try Again
                </Button>
                <Link href={`/games/${SLUG}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
                  All Forts
                </Link>
              </div>
            </Overlay>
          )}
        </div>
        <div role="radiogroup" aria-label="Troop to deploy" className="mt-3 grid grid-cols-4 gap-2">
          {TROOP_ORDER.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={selected === k}
              disabled={hud.army[k] === 0}
              onClick={() => setSelected(k)}
              className="flex min-h-16 flex-col items-center justify-center rounded-2xl border-2 border-border bg-card px-1 py-1.5 text-center shadow-clay outline-none transition-[transform,border-color] duration-100 hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40 aria-checked:border-primary"
            >
              {(() => {
                const Icon = TROOP_ICON[k];
                return <Icon className="size-5" aria-hidden="true" />;
              })()}
              <span className="text-xs font-bold leading-tight">{TROOPS[k].name}</span>
              <span className="text-sm font-black tabular-nums">×{hud.army[k]}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

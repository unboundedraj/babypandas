"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
import { HOLES, STEP, newGame, nextHole, parTotal, parText, putt, step, toPar, totalStrokes, type PuttEvent, type State } from "./engine";
import { Effects, Renderer, readPalette, soundFor, type Palette } from "./render";

const SLUG = "panda-putt";
const PULL = 150; // course units of pull for full power
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
const towardCup = (s: State) => Math.atan2(HOLES[s.hole].cup.y - s.ball.y, HOLES[s.hole].cup.x - s.ball.x);

export function PandaPuttPlay() {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestTimes)[SLUG];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const stateRef = useRef<State>(newGame());
  const phaseRef = useRef<ArcadePhase>("menu");
  const aimRef = useRef({ angle: -Math.PI / 2, power: 0.45 });
  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const showAim = useRef(false);
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<ArcadePhase>("menu");
  const [hud, setHud] = useState({ hole: 1, strokes: 0, total: 0, toPar: 0 });
  const [result, setResult] = useState<{ total: number; toPar: number; best: boolean; card: number[] } | null>(null);
  const { ref: fullRef, ...fs } = useFullscreen();
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    if (process.env.NODE_ENV === "development")
      (window as unknown as { __pandaPutt?: { get: () => State; holes: typeof HOLES; putt: (a: number, p: number) => void } }).__pandaPutt = {
        get: () => stateRef.current,
        holes: HOLES,
        putt: (a, p) => putt(stateRef.current, a, p),
      };
  }, []);

  const start = useCallback(() => {
    stateRef.current = newGame();
    aimRef.current = { angle: towardCup(stateRef.current), power: 0.45 };
    showAim.current = true;
    startedAt.current = Date.now();
    setResult(null);
    setPhase("playing");
  }, []);
  const togglePause = useCallback(() => setPhase((p) => (p === "playing" ? "paused" : p === "paused" ? "playing" : p)), []);

  const shoot = useCallback(() => {
    const s = stateRef.current;
    if (phaseRef.current !== "playing" || s.phase !== "aim") return;
    putt(s, aimRef.current.angle, aimRef.current.power);
    showAim.current = false;
  }, []);

  const finish = useCallback(
    (s: State) => {
      const total = totalStrokes(s);
      const isBest = settings.recordBestTime(SLUG, total);
      const me = session?.user ? displayName(session.user) : (settings.playerNames.get()[0] ?? "You");
      void record({ id: newRecordId(), ...soloRecord(SLUG, me, startedAt.current, `${total} strokes · ${parText(toPar(s))}`, total) });
      setResult({ total, toPar: toPar(s), best: isBest, card: s.strokes.slice() });
      setPhase("over");
    },
    [record, session],
  );
  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  }, [finish]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      const playing = phaseRef.current === "playing";
      if ((e.code === "KeyP" || e.code === "Escape") && (playing || phaseRef.current === "paused")) {
        e.preventDefault();
        togglePause();
        return;
      }
      if (!playing || stateRef.current.phase !== "aim") return;
      const a = aimRef.current;
      const fine = e.shiftKey ? 0.25 : 1;
      if (e.code === "ArrowLeft" || e.code === "KeyA") a.angle -= 0.05 * fine;
      else if (e.code === "ArrowRight" || e.code === "KeyD") a.angle += 0.05 * fine;
      else if (e.code === "ArrowUp" || e.code === "KeyW") a.power = Math.min(1, a.power + 0.04 * fine);
      else if (e.code === "ArrowDown" || e.code === "KeyS") a.power = Math.max(0.05, a.power - 0.04 * fine);
      else if (e.code === "Space" || e.code === "Enter") {
        if (!e.repeat) shoot();
      } else return;
      e.preventDefault();
      showAim.current = true;
    };
    const vis = () => document.hidden && setPhase((p) => (p === "playing" ? "paused" : p));
    window.addEventListener("keydown", kd);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("keydown", kd);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [shoot, togglePause]);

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
    let sunkFor = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      const playing = phaseRef.current === "playing";
      if (playing) {
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 16) {
          step(s);
          acc -= STEP;
          n++;
        }
        if (n === 16) acc = 0;
        // After a hole is done, move on.
        if (s.phase === "sunk") {
          sunkFor += dt;
          if (sunkFor > 1.9) {
            sunkFor = 0;
            nextHole(s);
            if ((s.phase as State["phase"]) === "aim") {
              aimRef.current = { angle: towardCup(s), power: 0.45 };
              showAim.current = true;
            }
          }
        } else sunkFor = 0;
        if (s.phase === "done") {
          phaseRef.current = "over";
          finishRef.current(s);
        }
      } else acc = 0;
      const events: PuttEvent[] = s.events;
      s.events = [];
      if (events.length) {
        fx.consume(events, s, !motionReducedNow());
        for (const e of events) {
          const name = soundFor(e);
          if (name) playSound(name);
          if (e.type === "stop") showAim.current = true;
        }
      }
      fx.update(playing ? dt : 0, s);
      const aim = playing && s.phase === "aim" && showAim.current ? aimRef.current : null;
      renderer.draw(s, fx, palette, now / 1000, playing && !motionReducedNow(), aim);
      if (now - hudAt > 100) {
        hudAt = now;
        const next = { hole: s.hole + 1, strokes: s.strokes[s.hole] ?? 0, total: totalStrokes(s), toPar: toPar(s) };
        setHud((o) => (o.hole === next.hole && o.strokes === next.strokes && o.total === next.total && o.toPar === next.toPar ? o : next));
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      theme.disconnect();
    };
  }, []);

  // Press anywhere, pull back, let go.
  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return rendererRef.current!.toCourse(e.clientX - r.left, e.clientY - r.top, r.width);
  };
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== "playing" || stateRef.current.phase !== "aim") return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = point(e);
    dragRef.current = { id: e.pointerId, x: p.x, y: p.y };
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const p = point(e);
    const dx = d.x - p.x;
    const dy = d.y - p.y;
    const len = Math.hypot(dx, dy);
    if (len < 4) return;
    aimRef.current = { angle: Math.atan2(dy, dx), power: Math.min(1, len / PULL) };
    showAim.current = true;
  };
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    const p = point(e);
    if (Math.hypot(d.x - p.x, d.y - p.y) >= 10) shoot();
  };

  return (
    <div ref={fullRef} className={cn("mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7", fs.active && "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background")}>
      <div className={cn("mx-auto w-full", fs.active ? "max-w-[calc((100svh-7rem)*0.625)]" : "max-w-[min(28rem,calc((100svh-11rem)*0.625))]")}>
        <ArcadeHeader slug={SLUG} name="Panda Putt" phase={phase} onTogglePause={togglePause} fs={fs}>
          <Stat label={`Hole ${hud.hole}`} value={String(hud.strokes)} big />
          <Stat label="Total" value={`${hud.total} · ${parText(hud.toPar)}`} />
        </ArcadeHeader>
        <p className="sr-only" aria-live="polite">
          {phase === "over" && result ? `Round over: ${result.total} strokes, ${parText(result.toPar)}.` : `Hole ${hud.hole}, par ${HOLES[hud.hole - 1]?.par}. ${hud.strokes} strokes on this hole.`}
        </p>
        <div className="relative overflow-hidden rounded-3xl border border-border bg-[var(--pg-rough)] shadow-clay">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="Panda Putt green"
            className="block aspect-[5/8] w-full touch-none select-none"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={() => (dragRef.current = null)}
          />
          {phase === "menu" && <MenuOverlay title="Panda Putt" text={`Nine holes of garden mini golf, par ${parTotal()}. Press anywhere, pull back and let go to putt; the further you pull, the harder.`} onStart={start} />}
          {phase === "paused" && <PausedOverlay onResume={togglePause} />}
          {phase === "over" && result && (
            <ResultOverlay
              slug={SLUG}
              why={`Round over · ${parText(result.toPar)}`}
              value={`${result.total}`}
              isBest={result.best}
              bestText={best !== undefined ? `Best: ${best} strokes` : ""}
              onAgain={start}
              extra={
                <table className="text-xs tabular-nums">
                  <thead>
                    <tr className="text-muted-foreground">
                      <th className="px-1 text-left font-bold">Hole</th>
                      {HOLES.map((_, i) => (
                        <th key={i} className="w-5 px-0.5 font-bold">
                          {i + 1}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="text-muted-foreground">
                      <td className="px-1 text-left">Par</td>
                      {HOLES.map((h, i) => (
                        <td key={i}>{h.par}</td>
                      ))}
                    </tr>
                    <tr className="font-black">
                      <td className="px-1 text-left">You</td>
                      {result.card.map((n, i) => (
                        <td key={i} className={n < HOLES[i].par ? "text-[var(--pg-flag)]" : undefined}>
                          {n}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              }
            />
          )}
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          <span className="pointer-coarse:hidden">Drag back from anywhere and let go, or ← → aim, ↑ ↓ power, Space putts · Shift for fine aim · P pause</span>
          <span className="hidden pointer-coarse:inline">Press anywhere, pull back and let go to putt</span>
        </p>
      </div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { classesFor } from "@/games/colors";
import { playSound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import type { BoardProps } from "../types";
import { FRAMES, bowlEngine as engine, frames, position, type BowlState } from "./engine";
import { STEP, START_MAX, roll, type Pin, type Roll } from "./physics";
import { drawBall, drawLane, drawPath, drawPin, readBowlColors, type BowlColors } from "./render";

/** Frames kept every this many physics steps for the replay. */
const EVERY = 2;
/** Pulling back this many pixels is full power. */
const FULL_PULL = 160;

interface Replay {
  shot: number;
  before: Pin[];
  frames: Float64Array[];
  fellAt: number[];
  events: { step: number; kind: string; speed: number }[];
  next: number;
  startedAt: number;
}

export function BowlBoard({ state, players, onMove, me, interactive = true }: BoardProps<BowlState, Roll>) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 360, h: 480 });
  const seat = state.turn;
  const mine = me === undefined ? !players[seat]?.isBot : me === state.players[seat];
  const canRoll = interactive && !state.over && mine;

  // The bowler's choices, kept between rolls so they can adjust.
  const [spot, setSpot] = useState(0);
  const [aim, setAim] = useState(0);
  const [power, setPower] = useState(0.75);
  const [hook, setHook] = useState(0);

  const [shotKey, setShotKey] = useState(state.shots);
  const [animating, setAnimating] = useState(false);
  if (shotKey !== state.shots) {
    // A new roll came in: replay it (always: the rolling ball is the game).
    setShotKey(state.shots);
    setAnimating(Boolean(state.last));
  }
  const replay = useRef<Replay | null>(null);
  const colors = useRef<BowlColors | null>(null);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const maxH = Math.max(340, window.innerHeight * 0.62);
      const w = Math.min(el.clientWidth, maxH / 1.3);
      setSize({ w, h: w * 1.3 });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const last = state.last;
    if (!animating || !last) {
      replay.current = null;
      return;
    }
    if (replay.current?.shot === state.shots) return;
    const sim = roll(last.before, last.move, EVERY);
    const fellAt = last.before.map(() => Infinity);
    sim.frames!.forEach((f, k) => last.before.forEach((_, i) => f[4 + i * 5] && fellAt[i] === Infinity && (fellAt[i] = k)));
    replay.current = { shot: state.shots, before: last.before, frames: sim.frames!, fellAt, events: sim.events, next: 0, startedAt: performance.now() };
  }, [animating, state.last, state.shots]);

  const draw = useCallback(
    (now: number) => {
      const el = canvas.current;
      const ctx = el?.getContext("2d");
      if (!el || !ctx) return true;
      colors.current ??= readBowlColors();
      const c = colors.current;
      const dpr = window.devicePixelRatio || 1;
      if (el.width !== Math.round(size.w * dpr) || el.height !== Math.round(size.h * dpr)) {
        el.width = Math.round(size.w * dpr);
        el.height = Math.round(size.h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const v = { w: size.w, h: size.h };
      drawLane(ctx, v, c);

      let done = true;
      const items: { y: number; draw: () => void }[] = [];
      const r = replay.current;
      if (animating && r?.shot !== state.shots) {
        done = false;
        for (const p of state.last!.before) items.push({ y: p.y, draw: () => drawPin(ctx, v, c, p.x, p.y, 0, 0, 0) });
      } else if (r && r.frames.length) {
        const steps = Math.max(0, now - r.startedAt) / (STEP * 1000);
        const k = Math.floor(steps / EVERY);
        // Hold the last frame a moment so the pins can be seen lying there.
        const hold = 45;
        if (k < r.frames.length - 1 + hold) {
          done = false;
          const i0 = Math.min(k, r.frames.length - 1);
          const a = r.frames[i0];
          const b = r.frames[Math.min(i0 + 1, r.frames.length - 1)];
          const t = k < r.frames.length - 1 ? steps / EVERY - k : 0;
          const lerp = (o: number) => (Number.isNaN(b[o]) ? a[o] : a[o] + (b[o] - a[o]) * t);
          r.before.forEach((_, i) => {
            const o = 2 + i * 5;
            if (Number.isNaN(a[o])) return;
            const x = lerp(o);
            const y = lerp(o + 1);
            const tilt = Math.min(1, Math.max(0, (k - r.fellAt[i]) / 9));
            items.push({ y, draw: () => drawPin(ctx, v, c, x, y, tilt, a[o + 3], a[o + 4]) });
          });
          if (!Number.isNaN(a[0])) {
            const bx = lerp(0);
            const by = lerp(1);
            items.push({ y: by, draw: () => drawBall(ctx, v, c, bx, by, by / 12) });
          }
          while (r.next < r.events.length && r.events[r.next].step <= steps) {
            const e = r.events[r.next++];
            if (e.kind === "fall") playSound(e.speed > 200 ? "brick" : "bonk");
            else if (e.kind === "gutter") playSound("swish");
          }
        } else replay.current = { ...r, frames: [] };
      }
      if (done) {
        for (const p of state.pins) items.push({ y: p.y, draw: () => drawPin(ctx, v, c, p.x, p.y, 0, 0, 0) });
        if (canRoll) {
          const path = roll([], { x: spot, dx: aim, dy: 1, power, hook }, 2).frames!.map((f) => [f[0], f[1]] as [number, number]).filter(([x]) => !Number.isNaN(x));
          drawPath(ctx, v, c, path);
          items.push({ y: 0, draw: () => drawBall(ctx, v, c, spot, 0, 1.2) });
        }
      }
      items.sort((p, q) => q.y - p.y).forEach((it) => it.draw());
      return done;
    },
    [aim, animating, canRoll, hook, power, size, spot, state.last, state.pins, state.shots],
  );

  useEffect(() => {
    let raf = 0;
    const tick = (t: number) => {
      const finished = draw(t);
      if (!finished) raf = requestAnimationFrame(tick);
      else if (animating) setAnimating(false);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animating, draw]);

  useEffect(() => {
    const obs = new MutationObserver(() => {
      colors.current = null;
      draw(performance.now());
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, [draw]);

  function send(r: Roll = { x: spot, dx: aim, dy: 1, power, hook }) {
    if (!canRoll || animating) return;
    if (engine.isValidMove(state, r, state.players[seat])) onMove(r);
  }

  // Press anywhere, pull back (down) to set power; pulling to one side aims the other way. Let go to roll.
  const drag = useRef<{ x: number; y: number; id: number; aim0: number } | null>(null);
  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!canRoll || animating) return;
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, aim0: aim };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  const pullOf = (e: React.PointerEvent) => {
    const d = drag.current!;
    const down = e.clientY - d.y;
    const side = e.clientX - d.x;
    return { power: Math.min(1, Math.max(0, down / FULL_PULL)), aim: Math.max(-0.08, Math.min(0.08, -side / 2400)), ok: down > 18 };
  };
  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.id !== e.pointerId) return;
    const p = pullOf(e);
    if (!p.ok) return;
    setPower(p.power);
    setAim(p.aim);
  }
  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.id !== e.pointerId) return;
    const p = pullOf(e);
    drag.current = null;
    if (p.ok) send({ x: spot, dx: p.aim, dy: 1, power: Math.max(0.05, p.power), hook });
  }
  function onKeyDown(e: React.KeyboardEvent<HTMLCanvasElement>) {
    if (!canRoll || animating) return;
    const k = e.key;
    if (k === "a" || k === "A" || k === "d" || k === "D") setSpot((s) => Math.max(-START_MAX, Math.min(START_MAX, s + (k.toLowerCase() === "a" ? -2 : 2))));
    else if (k === "ArrowLeft" || k === "ArrowRight") setAim((a) => Math.max(-0.08, Math.min(0.08, a + (k === "ArrowLeft" ? -0.002 : 0.002))));
    else if (k === "ArrowUp" || k === "ArrowDown") setPower((p) => Math.max(0.05, Math.min(1, p + (k === "ArrowUp" ? 0.05 : -0.05))));
    else if (k === "q" || k === "Q" || k === "e" || k === "E") setHook((h) => Math.max(-1, Math.min(1, h + (k.toLowerCase() === "q" ? -0.1 : 0.1))));
    else if (k === "Enter" || k === " ") send();
    else return;
    e.preventDefault();
  }

  const slider = "h-11 min-w-0 flex-1 accent-primary";
  return (
    <div className="space-y-4">
      <div ref={wrap} className="flex w-full justify-center">
        <canvas
          ref={canvas}
          tabIndex={0}
          role="img"
          aria-label={`Bowling lane, ${state.pins.length} pins standing. ${canRoll ? "Press anywhere and pull down to set power (to one side to aim), then let go to roll. Keyboard: A and D move the ball, Left and Right aim, Up and Down set power, Q and E curve, Enter rolls." : "Waiting for the bowler."}`}
          className={cn("touch-none rounded-[1.25rem] shadow-clay outline-none focus-visible:ring-3 focus-visible:ring-ring/50", canRoll && !animating ? "cursor-grab active:cursor-grabbing" : "cursor-default")}
          style={{ width: size.w, height: size.h }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (drag.current = null)}
          onKeyDown={onKeyDown}
        />
      </div>

      {canRoll && !animating && (
        <div className="space-y-2 rounded-3xl border border-border bg-card p-4 shadow-clay">
          <label className="flex items-center gap-3 text-sm font-bold">
            <span className="w-14">Spot</span>
            <input type="range" min={-START_MAX} max={START_MAX} step={1} value={spot} onChange={(e) => setSpot(Number(e.target.value))} className={slider} aria-valuetext={spot === 0 ? "Middle" : `${Math.abs(spot)} cm ${spot < 0 ? "left" : "right"}`} />
          </label>
          <label className="flex items-center gap-3 text-sm font-bold">
            <span className="w-14">Aim</span>
            <input type="range" min={-0.08} max={0.08} step={0.001} value={aim} onChange={(e) => setAim(Number(e.target.value))} className={slider} aria-valuetext={aim === 0 ? "Straight" : `${aim < 0 ? "Left" : "Right"} ${Math.round(Math.abs(aim) * 1000)}`} />
          </label>
          <label className="flex items-center gap-3 text-sm font-bold">
            <span className="w-14">Curve</span>
            <input type="range" min={-1} max={1} step={0.05} value={hook} onChange={(e) => setHook(Number(e.target.value))} className={slider} aria-valuetext={hook === 0 ? "None" : `${Math.round(Math.abs(hook) * 100)}% ${hook < 0 ? "left" : "right"}`} />
            <span className="w-12 text-right text-xs tabular-nums">{hook === 0 ? "None" : `${hook < 0 ? "←" : "→"} ${Math.round(Math.abs(hook) * 100)}`}</span>
          </label>
          <label className="flex items-center gap-3 text-sm font-bold">
            <span className="w-14">Power</span>
            <input type="range" min={5} max={100} value={Math.round(power * 100)} onChange={(e) => setPower(Number(e.target.value) / 100)} className={slider} aria-valuetext={`${Math.round(power * 100)}%`} />
            <span className="w-12 text-right text-xs tabular-nums">{Math.round(power * 100)}%</span>
          </label>
          <div className="flex justify-end pt-1">
            <Button size="lg" className="w-full sm:w-auto" onClick={() => send()}>
              <Circle aria-hidden="true" />
              Roll Ball
            </Button>
          </div>
        </div>
      )}

      <ScoreSheet state={state} players={players} />
    </div>
  );
}

function ScoreSheet({ state, players }: { state: BowlState; players: BoardProps<BowlState, Roll>["players"] }) {
  return (
    <div className="overflow-x-auto rounded-3xl border border-border bg-card p-3 shadow-clay">
      <table className="w-full min-w-[34rem] border-collapse text-center text-xs tabular-nums">
        <thead>
          <tr className="text-muted-foreground">
            <th className="w-24 p-1 text-left font-bold">Player</th>
            {Array.from({ length: FRAMES }, (_, f) => (
              <th key={f} className="p-1 font-bold">
                {f + 1}
              </th>
            ))}
            <th className="p-1 font-bold">Total</th>
          </tr>
        </thead>
        <tbody>
          {players.map((p, s) => {
            const sheet = frames(state.rolls[s]);
            const at = position(state.rolls[s]);
            return (
              <tr key={p.id} className={cn("border-t border-border", s === state.turn && !state.over && "bg-highlight-soft/60")}>
                <th className="max-w-24 truncate p-1 text-left font-bold">
                  <span className={cn("mr-1.5 inline-block size-2.5 rounded-full", classesFor(p.color).bg)} aria-hidden="true" />
                  {p.name}
                </th>
                {Array.from({ length: FRAMES }, (_, f) => (
                  <td key={f} className={cn("border-l border-border p-0.5", s === state.turn && f === at.frame && !state.over && "outline-2 -outline-offset-2 outline-highlight")}>
                    <div className="flex justify-end gap-0.5 font-bold">
                      {(sheet.marks[f] ?? []).map((m, k) => (
                        <span key={k} className={cn("min-w-3", (m === "X" || m === "/") && "text-highlight")}>
                          {m}
                        </span>
                      ))}
                    </div>
                    <div className="h-4 font-heading font-black">{sheet.scores[f] ?? ""}</div>
                  </td>
                ))}
                <td className="border-l border-border p-1 font-heading text-base font-black">{sheet.total}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

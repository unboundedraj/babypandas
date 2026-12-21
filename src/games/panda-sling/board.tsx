"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { playSound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import type { BoardProps } from "../types";
import { ammoLeft, slingEngine as engine, type SlingMove, type SlingState } from "./engine";
import { STEP, WORLD_W, facing, simulate, type Ammo, type Body, type SimEvent } from "./physics";
import { VIEW_H, VIEW_TOP, drawAbove, drawBody, drawPath, drawPuffs, drawScenery, drawSling, puffsFor, readSlingColors, type Puff, type SlingColors } from "./render";

/** Frames kept every this many physics steps for the replay. */
const EVERY = 2;
/** Pulling back this many screen pixels is full power. */
const FULL_PULL = 130;
const MIN_ANGLE = -15;
const MAX_ANGLE = 80;

const AMMO: { id: Ammo; name: string; hint: string }[] = [
  { id: "boulder", name: "Boulder", hint: "Heavy and steady" },
  { id: "triple", name: "Triple", hint: "Splits in three on the way down" },
  { id: "cracker", name: "Cracker", hint: "Bursts where it lands" },
];

interface Replay {
  shot: number;
  cast: Body[];
  frames: Float64Array[];
  events: SimEvent[];
  next: number;
  startedAt: number;
  ammo: Ammo;
}

interface Aim {
  angle: number;
  power: number;
}

export function SlingBoard({ state, players, onMove, me, interactive = true }: BoardProps<SlingState, SlingMove>) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scale, setScale] = useState(4);
  const still = usePrefersReducedMotion();

  const side = state.turn;
  const dir = facing(side);
  const mine = me === undefined ? !players[side]?.isBot : me === state.players[side];
  const canShoot = interactive && state.winner === null && mine;

  // Aim and power stay as each player left them, to correct from the last shot.
  const [aims, setAims] = useState<[Aim, Aim]>([
    { angle: 40, power: 0.7 },
    { angle: 40, power: 0.7 },
  ]);
  const { angle, power } = aims[side];
  const setAim = (next: Partial<Aim>) =>
    setAims((a) => {
      const copy: [Aim, Aim] = [a[0], a[1]];
      copy[side] = { ...copy[side], ...next };
      return copy;
    });
  const [picked, setPicked] = useState<Ammo>("boulder");
  const ammo = ammoLeft(state, side, picked) > 0 ? picked : "boulder";
  const [pulling, setPulling] = useState(false);

  const [shotKey, setShotKey] = useState(state.shots);
  const [animating, setAnimating] = useState(false);
  if (shotKey !== state.shots) {
    // A new shot came in: replay it (always: the flight and the tumble are the game).
    setShotKey(state.shots);
    setAnimating(Boolean(state.last));
    setPicked("boulder");
    setPulling(false);
  }

  const replay = useRef<Replay | null>(null);
  const puffs = useRef<Puff[]>([]);
  const colors = useRef<SlingColors | null>(null);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => setScale(el.clientWidth / WORLD_W);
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
    const sim = simulate(last.before, { side: last.by, ...last.move }, EVERY);
    replay.current = { shot: state.shots, cast: sim.cast!, frames: sim.frames!, events: sim.events, next: 0, startedAt: performance.now(), ammo: last.move.ammo };
  }, [animating, state.last, state.shots]);

  const colour0 = players[0]?.color ?? "player-1";
  const colour1 = players[1]?.color ?? "player-2";
  const draw = useCallback(
    (now: number) => {
      const el = canvas.current;
      const ctx = el?.getContext("2d");
      if (!el || !ctx) return true;
      colors.current ??= readSlingColors([colour0, colour1]);
      const c = colors.current;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(WORLD_W * scale * dpr);
      const h = Math.round(VIEW_H * scale * dpr);
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
      const k = w / WORLD_W;
      ctx.setTransform(k, 0, 0, k, 0, -VIEW_TOP * k);
      drawScenery(ctx, c);

      let bodies: Body[] = state.bodies;
      let done = true;
      const r = replay.current;
      if (animating && r?.shot !== state.shots) {
        // The replay is still being built: hold the castles as they were.
        bodies = state.last!.before;
        done = false;
      } else if (r && r.frames.length) {
        const steps = Math.max(0, now - r.startedAt) / (STEP * 1000);
        const i = Math.floor(steps / EVERY);
        if (i < r.frames.length - 1) {
          done = false;
          const t = steps / EVERY - i;
          const a = r.frames[i];
          const b = r.frames[i + 1];
          bodies = [];
          for (let j = 0; j * 5 < a.length; j++) {
            if (Number.isNaN(a[j * 5])) continue;
            const to = Number.isNaN(b[j * 5]) ? a : b;
            const mix = (n: number) => a[j * 5 + n] + (to[j * 5 + n] - a[j * 5 + n]) * t;
            const cs = mix(2);
            const sn = mix(3);
            const l = Math.hypot(cs, sn) || 1;
            bodies.push({ ...r.cast[j], x: mix(0), y: mix(1), c: cs / l, s: sn / l, hp: a[j * 5 + 4] });
          }
          while (r.next < r.events.length && r.events[r.next].step <= steps) {
            const e = r.events[r.next++];
            if (e.kind === "boom") playSound("boom");
            else if (e.kind === "ko") playSound("pop");
            else if (e.kind === "break") playSound("brick");
            else if (e.kind === "split") playSound("swish");
            else if (e.speed > 26) playSound(e.mat === "stone" ? "clink" : "bonk");
            if (!still) puffs.current.push(...puffsFor(e, c, now));
          }
        } else replay.current = { ...r, frames: [] };
      }

      const rocks = bodies.filter((b) => b.kind === "rock");
      const look = rocks[0] ?? null;
      const rad = (angle * Math.PI) / 180;
      const dx = Math.cos(rad) * dir;
      const dy = -Math.sin(rad);
      const aiming = done && canShoot;
      for (const s of [0, 1] as const) drawSling(ctx, c, s, aiming && s === side ? { dx, dy, amount: pulling ? Math.max(0.25, power) : 0.25 + power * 0.4, ammo } : null, now);
      for (const b of bodies) if (b.kind !== "rock") drawBody(ctx, c, b, look, now);
      for (const b of rocks) {
        drawBody(ctx, c, b, null, now, rocks.length > 1 ? "boulder" : r?.ammo);
        if (b.y < VIEW_TOP) drawAbove(ctx, c, b.x);
      }
      if (aiming) drawPath(ctx, c, side, dx, dy, power);
      if (puffs.current.length) {
        drawPuffs(ctx, puffs.current, now);
        puffs.current = puffs.current.filter((p) => now - p.born < p.life);
      }
      return done;
    },
    [ammo, angle, animating, canShoot, colour0, colour1, dir, power, pulling, scale, side, state.bodies, state.last, state.shots, still],
  );

  useEffect(() => {
    let raf = 0;
    const tick = (t: number) => {
      const finished = draw(t);
      if (finished && animating) setAnimating(false);
      if (!finished || puffs.current.length) raf = requestAnimationFrame(tick);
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

  function launch(a = angle, p = power) {
    if (!canShoot || animating) return;
    const rad = (a * Math.PI) / 180;
    const move: SlingMove = { dx: Math.cos(rad) * dir, dy: -Math.sin(rad), power: p, ammo };
    if (engine.isValidMove(state, move, state.players[side])) onMove(move);
  }

  // Press anywhere, pull back and let go. Return to the start to change your mind.
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const pullOf = (e: React.PointerEvent, from: { x: number; y: number }) => {
    const back = (from.x - e.clientX) * dir;
    const down = e.clientY - from.y;
    const strength = Math.min(1, Math.hypot(back, down) / FULL_PULL);
    const deg = (Math.atan2(down, back) * 180) / Math.PI;
    return { power: strength, angle: Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, deg)), ok: strength > 0.12 && deg > MIN_ANGLE - 25 && deg < MAX_ANGLE + 25 };
  };

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!canShoot || animating) return;
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    const p = pullOf(e, d);
    setPulling(p.ok);
    if (p.ok) setAim({ angle: p.angle, power: p.power });
  }

  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    drag.current = null;
    setPulling(false);
    const p = pullOf(e, d);
    if (p.ok) launch(p.angle, p.power);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLCanvasElement>) {
    if (!canShoot || animating) return;
    const fine = e.shiftKey ? 0.25 : 1;
    if (e.key === "ArrowUp" || e.key === "ArrowDown") setAim({ angle: Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, angle + (e.key === "ArrowUp" ? 1 : -1) * fine)) });
    else if (e.key === "ArrowLeft" || e.key === "ArrowRight") setAim({ power: Math.min(1, Math.max(0.05, power + (e.key === "ArrowRight" ? 0.02 : -0.02) * fine)) });
    else if (["1", "2", "3"].includes(e.key)) setPicked(AMMO[Number(e.key) - 1].id);
    else if (e.key === "Enter" || e.key === " ") launch();
    else return;
    e.preventDefault();
  }

  return (
    <div className="space-y-4">
      <div ref={wrap} className="w-full">
        <canvas
          ref={canvas}
          tabIndex={0}
          role="img"
          aria-label={`Two castles with a slingshot in front of each. ${canShoot ? "Press anywhere, pull back and let go to launch. Keyboard: Up and Down set the angle, Left and Right the power (hold Shift to fine-tune), 1 to 3 pick a stone, Enter launches." : "Waiting for the other player."}`}
          className={cn("block touch-none rounded-[1.25rem] shadow-clay outline-none focus-visible:ring-3 focus-visible:ring-ring/50", canShoot && !animating ? "cursor-grab active:cursor-grabbing" : "cursor-default")}
          style={{ width: WORLD_W * scale, height: VIEW_H * scale }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            drag.current = null;
            setPulling(false);
          }}
          onKeyDown={onKeyDown}
        />
      </div>

      {canShoot && !animating && (
        <div className="space-y-3 rounded-3xl border border-border bg-card p-4 shadow-clay">
          <div role="radiogroup" aria-label="Stone" className="grid grid-cols-3 gap-2">
            {AMMO.map((a) => {
              const left = ammoLeft(state, side, a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  role="radio"
                  aria-checked={ammo === a.id}
                  disabled={left <= 0}
                  onClick={() => setPicked(a.id)}
                  className={cn(
                    "flex min-h-12 flex-col items-center justify-center rounded-2xl border-2 px-2 py-1.5 text-center outline-none transition-[border-color,background-color] focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-45",
                    ammo === a.id ? "border-highlight bg-highlight-soft text-highlight-soft-foreground" : "border-border hover:border-foreground/30",
                  )}
                >
                  <span className="text-sm font-bold">
                    {a.name}
                    {Number.isFinite(left) && <span className="tabular-nums"> ×{left}</span>}
                  </span>
                  <span className="hidden text-xs sm:block">{a.hint}</span>
                </button>
              );
            })}
          </div>
          <label className="flex items-center gap-3 text-sm font-bold">
            <span className="w-14">Angle</span>
            <input type="range" min={MIN_ANGLE} max={MAX_ANGLE} step={0.5} value={angle} onChange={(e) => setAim({ angle: Number(e.target.value) })} className="h-11 min-w-0 flex-1 accent-primary" aria-valuetext={`${Math.round(angle)} degrees`} />
            <span className="w-10 text-right tabular-nums">{Math.round(angle)}°</span>
          </label>
          <label className="flex items-center gap-3 text-sm font-bold">
            <span className="w-14">Power</span>
            <input type="range" min={5} max={100} value={Math.round(power * 100)} onChange={(e) => setAim({ power: Number(e.target.value) / 100 })} className="h-11 min-w-0 flex-1 accent-primary" aria-valuetext={`${Math.round(power * 100)}%`} />
            <span className="w-10 text-right tabular-nums">{Math.round(power * 100)}%</span>
          </label>
          <div className="flex justify-end">
            <Button size="lg" className="w-full sm:w-auto" onClick={() => launch()}>
              <Rocket aria-hidden="true" />
              Launch Stone
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

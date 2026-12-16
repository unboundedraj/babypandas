"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { playSound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import type { BoardProps } from "../types";
import { defaultCueSpot, groupOf, onEight, poolEngine as engine, type PoolMove, type PoolState } from "./engine";
import { BALL_R, HEAD_X, POCKETS, POCKET_NAMES, STEP, TABLE_H, TABLE_W, aimGuide, canPlaceCue, simulate, type Ball } from "./physics";

/** Rail width around the cloth, in table units. */
const RAIL = 9;
const OUT_W = TABLE_W + RAIL * 2;
const OUT_H = TABLE_H + RAIL * 2;
/** Frames kept every this many physics steps for the replay. */
const EVERY = 2;
/** Dragging this far (table units) from where you pressed is full power. */
const FULL_DRAG = 55;

const SPINS: { top: number; side: number; label: string }[] = [
  { top: 0.7, side: -0.7, label: "Follow, left" },
  { top: 1, side: 0, label: "Follow" },
  { top: 0.7, side: 0.7, label: "Follow, right" },
  { top: 0, side: -1, label: "Left" },
  { top: 0, side: 0, label: "Centre" },
  { top: 0, side: 1, label: "Right" },
  { top: -0.7, side: -0.7, label: "Draw, left" },
  { top: -1, side: 0, label: "Draw" },
  { top: -0.7, side: 0.7, label: "Draw, right" },
];

type Colors = Record<string, string>;
const TOKENS = ["felt", "felt-edge", "rail", "rail-edge", "pocket", "diamond", "cue", "stick", "aim", "ball-1", "ball-2", "ball-3", "ball-4", "ball-5", "ball-6", "ball-7", "ball-8", "highlight", "primary"];

function readColors(): Colors {
  const css = getComputedStyle(document.documentElement);
  const out: Colors = {};
  for (const t of TOKENS) out[t] = css.getPropertyValue(t === "highlight" || t === "primary" ? `--${t}` : `--pool-${t}`).trim() || "#888";
  return out;
}

interface View {
  /** Portrait: the table stands up, the kitchen at the bottom. */
  portrait: boolean;
  /** Pixels per table unit. */
  scale: number;
}

const toTable = (v: View, sx: number, sy: number): [number, number] =>
  v.portrait ? [TABLE_W - (sy / v.scale - RAIL), sx / v.scale - RAIL] : [sx / v.scale - RAIL, sy / v.scale - RAIL];

/** Point the cue at something sensible when a turn starts. */
function defaultAim(state: PoolState): [number, number] {
  const cue = state.inHand ? defaultCueSpot(state) : state.balls.find((b) => b.n === 0)!;
  const g = state.groups[state.turn];
  const eight = state.broken && onEight(state, state.turn);
  const target = !state.broken
    ? { x: 150, y: TABLE_H / 2 }
    : state.balls.find((b) => b.pocket === null && b.n !== 0 && (eight ? b.n === 8 : !g ? b.n !== 8 : groupOf(b.n) === g));
  return target ? [target.x - cue.x, target.y - cue.y] : [1, 0];
}

function rotate(dx: number, dy: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [dx * c - dy * s, dx * s + dy * c];
}

export function PoolBoard({ state, players, onMove, me, interactive = true }: BoardProps<PoolState, PoolMove>) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<View>({ portrait: false, scale: 3 });
  const reduced = usePrefersReducedMotion();

  const seat = state.turn;
  const current = players[seat];
  const playing = state.winner === null;
  const mine = me === undefined ? !current?.isBot : me === state.players[seat];
  const canShoot = interactive && playing && mine;
  const eight = state.broken && onEight(state, seat);

  // The shooter's choices, reset for every new shot.
  const [aim, setAim] = useState<[number, number]>(() => defaultAim(state));
  const [power, setPower] = useState(0.5);
  const [spin, setSpin] = useState(4);
  const [cuePos, setCuePos] = useState<{ x: number; y: number } | null>(null);
  const [pocket, setPocket] = useState<number | null>(null);
  const [shotKey, setShotKey] = useState(state.shots);
  // A new shot came in: replay it (unless motion is off) and reset the shooter's choices.
  const [animating, setAnimating] = useState(false);
  if (shotKey !== state.shots) {
    setShotKey(state.shots);
    setAnimating(Boolean(state.last) && !reduced);
    setCuePos(null);
    setPocket(null);
    setSpin(4);
    setAim(defaultAim(state));
  }
  const placed = state.inHand ? (cuePos ?? defaultCueSpot(state)) : null;

  // The balls as drawn: the shot's replay while it runs, then the state.
  const replay = useRef<{ shot: number; frames: Float64Array[]; balls: Ball[]; startedAt: number; events: { step: number; kind: string; speed: number }[]; next: number } | null>(null);
  const colors = useRef<Colors | null>(null);

  const table: Ball[] = useMemo(
    () => state.balls.map((b) => (b.n === 0 && placed ? { n: 0, x: placed.x, y: placed.y, pocket: null } : b)),
    [state.balls, placed],
  );

  // Size: fill the width; stand the table up on narrow screens; keep it on screen.
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const portrait = w < 560;
      const across = portrait ? OUT_H : OUT_W;
      const tall = portrait ? OUT_W : OUT_H;
      const maxH = Math.max(320, window.innerHeight * (portrait ? 0.66 : 0.7));
      setView({ portrait, scale: Math.min(w / across, maxH / tall) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Build the replay of a new shot (not for the state the page opened with).
  useEffect(() => {
    const last = state.last;
    if (!animating || !last) {
      replay.current = null;
      return;
    }
    if (replay.current?.shot === state.shots) return;
    const sim = simulate(last.before, last.move, EVERY);
    replay.current = { shot: state.shots, frames: sim.frames!, balls: last.before, startedAt: performance.now(), events: sim.events, next: 0 };
  }, [animating, state.last, state.shots]);

  const draw = useCallback(
    (now: number) => {
      const el = canvas.current;
      if (!el) return true;
      const ctx = el.getContext("2d");
      if (!ctx) return true;
      colors.current ??= readColors();
      const c = colors.current;
      const v = view;
      const dpr = window.devicePixelRatio || 1;
      const wPx = (v.portrait ? OUT_H : OUT_W) * v.scale;
      const hPx = (v.portrait ? OUT_W : OUT_H) * v.scale;
      if (el.width !== Math.round(wPx * dpr) || el.height !== Math.round(hPx * dpr)) {
        el.width = Math.round(wPx * dpr);
        el.height = Math.round(hPx * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, wPx, hPx);

      // Work in table units from here on.
      ctx.save();
      if (v.portrait) {
        ctx.translate(0, hPx);
        ctx.rotate(-Math.PI / 2);
      }
      ctx.scale(v.scale, v.scale);
      ctx.translate(RAIL, RAIL);

      // Rails, cloth, head line, pockets.
      roundRect(ctx, -RAIL, -RAIL, OUT_W, OUT_H, 6);
      ctx.fillStyle = c.rail;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = c["rail-edge"];
      ctx.stroke();
      ctx.fillStyle = c.felt;
      ctx.fillRect(0, 0, TABLE_W, TABLE_H);
      ctx.strokeStyle = c["felt-edge"];
      ctx.lineWidth = 1.2;
      ctx.strokeRect(0.6, 0.6, TABLE_W - 1.2, TABLE_H - 1.2);
      ctx.fillStyle = c.diamond;
      for (let i = 1; i < 8; i++) {
        if (i === 4) continue;
        dot(ctx, (TABLE_W / 8) * i, -RAIL / 2, 0.7);
        dot(ctx, (TABLE_W / 8) * i, TABLE_H + RAIL / 2, 0.7);
      }
      for (let i = 1; i < 4; i++) {
        dot(ctx, -RAIL / 2, (TABLE_H / 4) * i, 0.7);
        dot(ctx, TABLE_W + RAIL / 2, (TABLE_H / 4) * i, 0.7);
      }
      const showKitchen = state.inHand === "kitchen" && !animating;
      ctx.strokeStyle = showKitchen ? c.aim : c["felt-edge"];
      ctx.globalAlpha = showKitchen ? 0.5 : 1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(HEAD_X, 0);
      ctx.lineTo(HEAD_X, TABLE_H);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      POCKETS.forEach((p, i) => {
        ctx.fillStyle = c.pocket;
        dot(ctx, p.x, p.y, p.r);
        if (canShoot && eight && !animating) {
          ctx.lineWidth = i === pocket ? 1.4 : 0.8;
          ctx.strokeStyle = i === pocket ? c.highlight : c.aim;
          ctx.globalAlpha = i === pocket ? 1 : 0.6;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r + 1.2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      });

      // Balls: from the replay while it runs, else the table.
      let balls: { n: number; x: number; y: number }[];
      let done = true;
      const r = replay.current;
      balls = table.filter((b) => b.pocket === null);
      if (animating && (!r || r.shot !== state.shots)) done = false; // the replay is being built
      else if (r && r.frames.length) {
        // rAF times can sit a little before the moment the replay was built.
        const steps = Math.max(0, now - r.startedAt) / (STEP * 1000);
        const k = Math.floor(steps / EVERY);
        if (k < r.frames.length - 1) {
          done = false;
          const t = steps / EVERY - k;
          const a = r.frames[k];
          const b = r.frames[k + 1];
          balls = [];
          r.balls.forEach((ball, i) => {
            const x = a[i * 2];
            const y = a[i * 2 + 1];
            if (Number.isNaN(x)) return;
            const x2 = b[i * 2];
            const y2 = b[i * 2 + 1];
            balls.push({ n: ball.n, x: Number.isNaN(x2) ? x : x + (x2 - x) * t, y: Number.isNaN(y2) ? y : y + (y2 - y) * t });
          });
          // Sounds up to now.
          while (r.next < r.events.length && r.events[r.next].step <= steps) {
            const e = r.events[r.next++];
            if (e.kind === "pot") playSound("moveAlt");
            else if (e.kind === "ball" && e.speed > 40) playSound("tap");
          }
        } else replay.current = { ...r, frames: [] };
      }

      for (const b of balls) drawBall(ctx, c, b.n, b.x, b.y, v.portrait);

      // Aim: cue stick, guide line, ghost ball.
      const cue = balls.find((b) => b.n === 0);
      if (done && canShoot && cue) {
        const [dx, dy] = aim;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        const g = aimGuide(table, dx, dy);
        if (g) {
          ctx.strokeStyle = c.aim;
          ctx.globalAlpha = 0.75;
          ctx.lineWidth = 0.45;
          ctx.setLineDash([1.6, 1.4]);
          ctx.beginPath();
          ctx.moveTo(cue.x, cue.y);
          ctx.lineTo(g.gx, g.gy);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(g.gx, g.gy, BALL_R, 0, Math.PI * 2);
          ctx.stroke();
          if (g.obj) {
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            ctx.moveTo(g.obj.x, g.obj.y);
            ctx.lineTo(g.obj.x + g.obj.dx * 22, g.obj.y + g.obj.dy * 22);
            ctx.stroke();
          }
          if (g.cue && (g.cue.dx || g.cue.dy)) {
            ctx.globalAlpha = 0.4;
            ctx.beginPath();
            ctx.moveTo(g.gx, g.gy);
            ctx.lineTo(g.gx + g.cue.dx * 12, g.gy + g.cue.dy * 12);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        // The stick, pulled back with the power.
        const back = BALL_R + 1.2 + power * 10;
        ctx.lineCap = "round";
        ctx.strokeStyle = c.stick;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cue.x - ux * back, cue.y - uy * back);
        ctx.lineTo(cue.x - ux * (back + 70), cue.y - uy * (back + 70));
        ctx.stroke();
        ctx.strokeStyle = c.cue;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cue.x - ux * back, cue.y - uy * back);
        ctx.lineTo(cue.x - ux * (back + 1.6), cue.y - uy * (back + 1.6));
        ctx.stroke();
        ctx.lineCap = "butt";
        if (placed && !canPlaceCue(state.balls, placed.x, placed.y, state.inHand === "kitchen")) {
          ctx.strokeStyle = c.highlight;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.arc(cue.x, cue.y, BALL_R + 1, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
      return done;
    },
    [aim, animating, canShoot, eight, placed, pocket, power, state.balls, state.inHand, state.shots, table, view],
  );

  // Redraw on any change; run frames while a replay plays.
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

  // Colours follow the theme.
  useEffect(() => {
    const obs = new MutationObserver(() => {
      colors.current = null;
      draw(performance.now());
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, [draw]);

  // Pointer: drag from anywhere to aim (the cue points away from your finger)
  // and pull further to add power; let go to shoot. A tap just aims.
  const drag = useRef<{ mode: "aim" | "place"; sx: number; sy: number; id: number } | null>(null);
  const cueNow = () => table.find((b) => b.n === 0 && b.pocket === null)!;
  const pointAt = (e: React.PointerEvent) => {
    const rect = canvas.current!.getBoundingClientRect();
    return toTable(view, e.clientX - rect.left, e.clientY - rect.top);
  };

  function shoot(pw = power) {
    if (!canShoot || animating) return;
    if (eight && pocket === null) return;
    const [dx, dy] = aim;
    const move: PoolMove = { dx, dy, power: Math.max(0.02, Math.min(1, pw)), top: SPINS[spin].top, side: SPINS[spin].side };
    if (state.inHand && placed) move.cue = { x: placed.x, y: placed.y };
    if (eight && pocket !== null) move.pocket = pocket;
    if (!engine.isValidMove(state, move, state.players[seat])) return;
    onMove(move);
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!canShoot || animating) return;
    const [x, y] = pointAt(e);
    const cue = cueNow();
    if (eight) {
      const hit = POCKETS.findIndex((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < (p.r + 5) ** 2);
      if (hit >= 0) {
        setPocket(hit);
        return;
      }
    }
    const grab = Math.max(BALL_R * 2.6, 22 / view.scale);
    const mode = state.inHand && (cue.x - x) ** 2 + (cue.y - y) ** 2 < grab * grab ? "place" : "aim";
    drag.current = { mode, sx: x, sy: y, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (mode === "aim" && (cue.x - x) ** 2 + (cue.y - y) ** 2 > 1) setAim([cue.x - x, cue.y - y]);
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const [x, y] = pointAt(e);
    if (d.mode === "place") {
      const px = Math.min(TABLE_W - BALL_R, Math.max(BALL_R, state.inHand === "kitchen" ? Math.min(HEAD_X, x) : x));
      const py = Math.min(TABLE_H - BALL_R, Math.max(BALL_R, y));
      setCuePos({ x: px, y: py });
      return;
    }
    const cue = cueNow();
    if ((cue.x - x) ** 2 + (cue.y - y) ** 2 > 1) setAim([cue.x - x, cue.y - y]);
    const pulled = Math.sqrt((x - d.sx) ** 2 + (y - d.sy) ** 2);
    setPower(Math.min(1, pulled / FULL_DRAG));
  }

  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (d.mode === "place") {
      // Snap back to a legal spot if dropped on a ball.
      if (placed && !canPlaceCue(state.balls, placed.x, placed.y, state.inHand === "kitchen")) setCuePos(null);
      return;
    }
    const [x, y] = pointAt(e);
    const pulled = Math.sqrt((x - d.sx) ** 2 + (y - d.sy) ** 2);
    if (pulled / FULL_DRAG >= 0.06) shoot(Math.min(1, pulled / FULL_DRAG));
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLCanvasElement>) {
    if (!canShoot || animating) return;
    const fine = e.shiftKey ? 0.1 : 1;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const turn = (e.key === "ArrowLeft" ? -1 : 1) * fine * (view.portrait ? 1 : 1);
      setAim((a) => rotate(a[0], a[1], turn));
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      setPower((p) => Math.min(1, Math.max(0.05, p + (e.key === "ArrowUp" ? 0.05 : -0.05))));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      shoot();
    }
  }

  const wPx = (view.portrait ? OUT_H : OUT_W) * view.scale;
  const hPx = (view.portrait ? OUT_W : OUT_H) * view.scale;
  const placeBad = placed && !canPlaceCue(state.balls, placed.x, placed.y, state.inHand === "kitchen");
  const hint = !canShoot
    ? null
    : state.inHand === "kitchen"
      ? null
      : state.inHand
        ? "Ball in hand: drag the white ball anywhere, then aim."
        : eight && pocket === null
          ? "Call a pocket for the 8: tap one on the table or below."
          : null;

  return (
    <div className="space-y-4">
      <div ref={wrap} className="flex w-full justify-center">
        <canvas
          ref={canvas}
          tabIndex={0}
          role="img"
          aria-label={`Pool table. ${canShoot ? "Drag to aim and pull back for power, then let go to shoot. Keyboard: Left and Right aim (hold Shift to fine-tune), Up and Down set power, Enter shoots." : "Waiting for the other player."}`}
          className={cn("touch-none rounded-[1.25rem] shadow-clay outline-none focus-visible:ring-3 focus-visible:ring-ring/50", canShoot && !animating ? "cursor-crosshair" : "cursor-default")}
          style={{ width: wPx, height: hPx }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (drag.current = null)}
          onKeyDown={onKeyDown}
        />
      </div>

      <TableSummary state={state} players={players} />

      {canShoot && !animating && (
        <div className="space-y-3 rounded-3xl border border-border bg-card p-4 shadow-clay">
          {hint && (
            <p className={cn("text-center text-sm font-bold", placeBad ? "text-destructive" : "text-muted-foreground")} aria-live="polite">
              {placeBad ? "The white ball can't sit on another ball." : hint}
            </p>
          )}
          {eight && (
            <div role="radiogroup" aria-label="Pocket for the 8" className="grid grid-cols-3 gap-2">
              {POCKET_NAMES.map((name, i) => (
                <button
                  key={name}
                  type="button"
                  role="radio"
                  aria-checked={pocket === i}
                  onClick={() => setPocket(i)}
                  className={cn(
                    "min-h-11 rounded-full border-2 px-2 text-sm font-bold capitalize outline-none transition-[border-color,background-color] focus-visible:ring-3 focus-visible:ring-ring/50",
                    pocket === i ? "border-highlight bg-highlight-soft text-highlight-soft-foreground" : "border-border hover:border-foreground/30",
                  )}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon-lg" aria-label="Turn aim left" onClick={() => setAim((a) => rotate(a[0], a[1], -0.4))}>
                <ChevronLeft aria-hidden="true" />
              </Button>
              <Button variant="outline" size="icon-lg" aria-label="Turn aim right" onClick={() => setAim((a) => rotate(a[0], a[1], 0.4))}>
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
            <label className="flex min-w-40 flex-1 items-center gap-3 text-sm font-bold">
              Power
              <input
                type="range"
                min={5}
                max={100}
                value={Math.round(power * 100)}
                onChange={(e) => setPower(Number(e.target.value) / 100)}
                className="h-11 flex-1 accent-primary"
                aria-valuetext={`${Math.round(power * 100)}%`}
              />
              <span className="w-10 text-right tabular-nums">{Math.round(power * 100)}%</span>
            </label>
          </div>
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start sm:justify-between">
            <SpinPicker value={spin} onChange={setSpin} />
            <Button size="lg" className="w-full sm:w-auto" disabled={(eight && pocket === null) || Boolean(placeBad)} onClick={() => shoot()}>
              <Target aria-hidden="true" />
              Take Shot
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Spin as a cue ball: tap where the cue should strike it. Opens from a small button. */
function SpinPicker({ value, onChange }: { value: number; onChange(i: number): void }) {
  const [open, setOpen] = useState(false);
  const s = SPINS[value];
  return (
    <div className="flex flex-col items-center gap-2">
      <Button variant="outline" size="lg" aria-expanded={open} aria-controls="pool-spin" onClick={() => setOpen((o) => !o)}>
        <span className="relative size-5 rounded-full border border-border bg-[var(--pool-cue)]" aria-hidden="true">
          <span className="absolute size-1.5 rounded-full bg-highlight" style={{ left: `${50 + s.side * 30}%`, top: `${50 - s.top * 30}%`, transform: "translate(-50%, -50%)" }} />
        </span>
        Spin: {s.label}
      </Button>
      {open && <SpinGrid value={value} onChange={onChange} />}
    </div>
  );
}

function SpinGrid({ value, onChange }: { value: number; onChange(i: number): void }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="text-xs font-bold text-muted-foreground" id="pool-spin-label">
        Where the cue hits the white ball
      </span>
      <div id="pool-spin" role="radiogroup" aria-labelledby="pool-spin-label" className="grid size-[9.5rem] grid-cols-3 rounded-full border-2 border-border bg-[var(--pool-cue)] p-2.5">
        {SPINS.map((s, i) => (
          <button
            key={s.label}
            type="button"
            role="radio"
            aria-checked={value === i}
            aria-label={s.label}
            onClick={() => onChange(i)}
            className="flex items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className={cn("block rounded-full transition-[background-color,transform]", value === i ? "size-3.5 bg-highlight" : "size-2 bg-[oklch(0.3_0.02_265/0.25)]")} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Which balls each player still has, as little discs (and a text line for screen readers). */
function TableSummary({ state, players }: { state: PoolState; players: BoardProps<PoolState, PoolMove>["players"] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {players.map((p, seat) => {
        const g = state.groups[seat];
        const left = g ? state.balls.filter((b) => groupOf(b.n) === g && b.pocket === null).map((b) => b.n) : [];
        return (
          <div key={p.id} className="flex min-h-11 items-center gap-2 rounded-2xl bg-muted px-3 py-2">
            <span className="truncate text-sm font-bold">{p.name}</span>
            <span className="ml-auto flex flex-wrap items-center justify-end gap-1">
              {!g ? (
                <span className="text-xs font-bold text-muted-foreground">Open table</span>
              ) : left.length ? (
                left.map((n) => <BallDisc key={n} n={n} />)
              ) : (
                <span className="flex items-center gap-1 text-xs font-bold text-muted-foreground">
                  On the <BallDisc n={8} />
                </span>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

const DISC_BG: Record<number, string> = {
  1: "bg-[var(--pool-ball-1)]",
  2: "bg-[var(--pool-ball-2)]",
  3: "bg-[var(--pool-ball-3)]",
  4: "bg-[var(--pool-ball-4)]",
  5: "bg-[var(--pool-ball-5)]",
  6: "bg-[var(--pool-ball-6)]",
  7: "bg-[var(--pool-ball-7)]",
  8: "bg-[var(--pool-ball-8)]",
};

function BallDisc({ n }: { n: number }) {
  const base = n > 8 ? n - 8 : n;
  return (
    <span
      className={cn("relative flex size-5 items-center justify-center overflow-hidden rounded-full text-[0.55rem] font-black", n > 8 ? "bg-[var(--pool-cue)]" : DISC_BG[base])}
      aria-label={`${n}`}
      role="img"
    >
      {n > 8 && <span className={cn("absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2", DISC_BG[base])} />}
      <span className="relative flex size-3 items-center justify-center rounded-full bg-[var(--pool-cue)] leading-none text-[oklch(0.2_0.02_265)]">{n}</span>
    </span>
  );
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBall(ctx: CanvasRenderingContext2D, c: Colors, n: number, x: number, y: number, portrait: boolean) {
  const R = BALL_R;
  // Shadow.
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  dot(ctx, x + 0.45, y + 0.55, R);
  const base = n === 0 ? c.cue : c[`ball-${n > 8 ? n - 8 : n}`];
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, R, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = n > 8 ? c.cue : base;
  ctx.fillRect(x - R, y - R, R * 2, R * 2);
  if (n > 8) {
    ctx.fillStyle = base;
    // The stripe runs across the screen, whichever way the table stands.
    if (portrait) ctx.fillRect(x - R * 0.55, y - R, R * 1.1, R * 2);
    else ctx.fillRect(x - R, y - R * 0.55, R * 2, R * 1.1);
  }
  // Soft highlight.
  const grad = ctx.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.1, x, y, R);
  grad.addColorStop(0, "rgba(255,255,255,0.55)");
  grad.addColorStop(0.45, "rgba(255,255,255,0)");
  grad.addColorStop(1, "rgba(0,0,0,0.22)");
  ctx.fillStyle = grad;
  ctx.fillRect(x - R, y - R, R * 2, R * 2);
  ctx.restore();
  if (n > 0) {
    ctx.fillStyle = c.cue;
    dot(ctx, x, y, R * 0.5);
    ctx.save();
    ctx.translate(x, y);
    if (portrait) ctx.rotate(Math.PI / 2);
    ctx.fillStyle = "#1b1b1f";
    ctx.font = `800 ${R * (n > 9 ? 0.62 : 0.72)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(n), 0, R * 0.04);
    ctx.restore();
  }
}

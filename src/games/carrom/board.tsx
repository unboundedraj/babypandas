"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { playSound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import type { BoardProps } from "../types";
import { canPlace, carromEngine as engine, colourOf, colourOfMan, freePos, menLeft, sideOf, teamOf, type CarromMove, type CarromState, type Team } from "./engine";
import { BASE, BASE_MAX, BASE_MIN, BOARD, FORWARD, MAN_R, POCKETS, POCKET_R, STEP, STRIKER_R, aimGuide, simulate, strikerAt, type Disc, type Side } from "./physics";

/** Width of the wooden frame around the playing surface, in board units. */
const FRAME = 6;
const OUT = BOARD + FRAME * 2;
/** Frames kept every this many physics steps for the replay. */
const EVERY = 2;
/** Pulling back this far (board units) is full power. */
const FULL_PULL = 42;
const MIN_PULL = 0.07;

const TOKENS = ["wood", "wood-edge", "frame", "frame-edge", "line", "accent", "pocket", "white", "white-edge", "black", "black-edge", "queen", "queen-edge", "striker", "striker-edge", "aim"] as const;
type Colors = Record<(typeof TOKENS)[number], string>;

function readColors(): Colors {
  const css = getComputedStyle(document.documentElement);
  return Object.fromEntries(TOKENS.map((t) => [t, css.getPropertyValue(`--cr-${t}`).trim() || "#888"])) as Colors;
}

/** A point as seen by the player on `side` (their baseline at the bottom) back to board units. */
function fromView(side: Side, x: number, y: number): [number, number] {
  switch (side) {
    case 0:
      return [x, y];
    case 1:
      return [y, BOARD - x];
    case 2:
      return [BOARD - x, BOARD - y];
    case 3:
      return [BOARD - y, x];
  }
}

function rotate(dx: number, dy: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
}

/** Whether (dx, dy) points forwards for this side. */
const forwards = (side: Side, dx: number, dy: number) => dx * FORWARD[side][0] + dy * FORWARD[side][1] > 0.02 * Math.sqrt(dx * dx + dy * dy);

export function CarromBoard({ state, players, onMove, me, interactive = true }: BoardProps<CarromState, CarromMove>) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scale, setScale] = useState(4);

  const seat = state.turn;
  const side = sideOf(state, seat);
  const playing = state.winner === null;
  const mine = me === undefined ? !players[seat]?.isBot : me === state.players[seat];
  const canShoot = interactive && playing && mine;

  // The shooter's choices, reset for every new shot.
  const [want, setWant] = useState(BOARD / 2);
  const [aim, setAim] = useState<[number, number]>([FORWARD[side][0], FORWARD[side][1]]);
  const [power, setPower] = useState(0.5);
  const [shotKey, setShotKey] = useState(state.shots);
  const [animating, setAnimating] = useState(false);
  if (shotKey !== state.shots) {
    // A new shot came in: replay it (always: the sliding men are the game) and reset the choices.
    setShotKey(state.shots);
    setAnimating(Boolean(state.last));
    setWant(BOARD / 2);
    setAim([FORWARD[side][0], FORWARD[side][1]]);
  }
  const pos = freePos(state, side, want);

  // Which side of the board is at the bottom: yours online and against the
  // bot; on a shared device, the shooter's (until their shot has played out).
  const human = players.findIndex((p) => !p.isBot);
  const mySeat = me === undefined ? -1 : state.players.indexOf(me);
  const shared = me === undefined && !players.some((p) => p.isBot);
  const viewSeat = mySeat >= 0 ? mySeat : shared ? (animating && state.last ? state.last.by : seat) : me === undefined ? Math.max(0, human) : 0;
  const viewSide = sideOf(state, viewSeat);

  const replay = useRef<{ shot: number; frames: Float64Array[]; discs: Disc[]; startedAt: number; events: { step: number; kind: string; speed: number }[]; next: number } | null>(null);
  const colors = useRef<Colors | null>(null);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => setScale(Math.min(el.clientWidth, Math.max(300, window.innerHeight * 0.66)) / OUT);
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
    const sim = simulate(last.before, last.move, EVERY);
    replay.current = { shot: state.shots, frames: sim.frames!, discs: last.before, startedAt: performance.now(), events: sim.events, next: 0 };
  }, [animating, state.last, state.shots]);

  const draw = useCallback(
    (now: number) => {
      const el = canvas.current;
      const ctx = el?.getContext("2d");
      if (!el || !ctx) return true;
      colors.current ??= readColors();
      const c = colors.current;
      const dpr = window.devicePixelRatio || 1;
      const px = Math.round(OUT * scale * dpr);
      if (el.width !== px || el.height !== px) {
        el.width = px;
        el.height = px;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, px, px);
      ctx.scale(px / OUT, px / OUT);
      ctx.translate(FRAME, FRAME);
      // Turn the board so the viewing side is at the bottom.
      ctx.translate(BOARD / 2, BOARD / 2);
      ctx.rotate((viewSide * Math.PI) / 2);
      ctx.translate(-BOARD / 2, -BOARD / 2);
      drawSurface(ctx, c);

      let discs = state.discs.filter((d) => !d.in);
      let done = true;
      const r = replay.current;
      if (animating && r?.shot !== state.shots) {
        // The replay is still being built: hold the board as it was before the shot.
        done = false;
        discs = state.last!.before.filter((d) => !d.in);
      } else if (r && r.frames.length) {
        const steps = Math.max(0, now - r.startedAt) / (STEP * 1000);
        const k = Math.floor(steps / EVERY);
        if (k < r.frames.length - 1) {
          done = false;
          const t = steps / EVERY - k;
          const a = r.frames[k];
          const b = r.frames[k + 1];
          discs = [];
          r.discs.forEach((d, i) => {
            const x = a[i * 2];
            const y = a[i * 2 + 1];
            if (Number.isNaN(x)) return;
            const x2 = Number.isNaN(b[i * 2]) ? x : b[i * 2];
            const y2 = Number.isNaN(b[i * 2 + 1]) ? y : b[i * 2 + 1];
            discs.push({ n: d.n, x: x + (x2 - x) * t, y: y + (y2 - y) * t, in: false });
          });
          while (r.next < r.events.length && r.events[r.next].step <= steps) {
            const e = r.events[r.next++];
            if (e.kind === "pocket") playSound("moveAlt");
            else if (e.kind === "hit" && e.speed > 45) playSound("clink");
          }
        } else replay.current = { ...r, frames: [] };
      }
      // Light always comes from the top left of the screen.
      const [lx, ly] = unrotate(viewSide, -0.5, -0.6);
      for (const d of discs) drawDisc(ctx, c, d.n, d.x, d.y, lx, ly);

      if (done && canShoot) {
        const at = strikerAt(side, pos);
        const len = Math.sqrt(aim[0] * aim[0] + aim[1] * aim[1]) || 1;
        const ux = aim[0] / len;
        const uy = aim[1] / len;
        const g = aimGuide(state.discs, at, aim[0], aim[1]);
        ctx.strokeStyle = c.aim;
        if (g) {
          ctx.globalAlpha = 0.75;
          ctx.lineWidth = 0.5;
          ctx.setLineDash([1.8, 1.4]);
          line(ctx, at.x, at.y, g.gx, g.gy);
          ctx.setLineDash([]);
          ring(ctx, g.gx, g.gy, STRIKER_R);
          if (g.man) line(ctx, g.man.x, g.man.y, g.man.x + g.man.dx * 16, g.man.y + g.man.dy * 16);
        }
        // Power: an arrow pulled back behind the striker.
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 1.1;
        ctx.lineCap = "round";
        const back = STRIKER_R + 1.2;
        line(ctx, at.x - ux * back, at.y - uy * back, at.x - ux * (back + 9 * power), at.y - uy * (back + 9 * power));
        ctx.lineCap = "butt";
        ctx.globalAlpha = 1;
        drawDisc(ctx, c, 0, at.x, at.y, lx, ly);
        ctx.lineWidth = 0.5;
        ctx.strokeStyle = c.aim;
        ring(ctx, at.x, at.y, STRIKER_R + 0.7);
      }
      return done;
    },
    [aim, animating, canShoot, pos, power, scale, side, state.discs, state.last, state.shots, viewSide],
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

  // Drag the striker to slide it along the baseline. Press anywhere else and
  // pull back like a slingshot; let go to shoot. A tap just aims at that spot.
  const drag = useRef<{ mode: "slide" | "pull"; sx: number; sy: number; id: number; pulled: boolean } | null>(null);
  const pointAt = (e: React.PointerEvent): [number, number] => {
    const rect = canvas.current!.getBoundingClientRect();
    return fromView(viewSide, (e.clientX - rect.left) / scale - FRAME, (e.clientY - rect.top) / scale - FRAME);
  };
  const along = (x: number, y: number) => (side === 0 ? x : side === 1 ? BOARD - y : side === 2 ? BOARD - x : y);

  function shoot(pw = power) {
    if (!canShoot || animating) return;
    const move: CarromMove = { pos, dx: aim[0], dy: aim[1], power: Math.max(0.02, Math.min(1, pw)) };
    if (engine.isValidMove(state, move, state.players[seat])) onMove(move);
  }

  function turnAim(deg: number) {
    setAim((a) => {
      const next = rotate(a[0], a[1], deg);
      return forwards(side, next[0], next[1]) ? next : a;
    });
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!canShoot || animating) return;
    const [x, y] = pointAt(e);
    const at = strikerAt(side, pos);
    const grab = Math.max(STRIKER_R * 1.8, 22 / scale);
    const mode = (at.x - x) ** 2 + (at.y - y) ** 2 < grab * grab ? "slide" : "pull";
    drag.current = { mode, sx: x, sy: y, id: e.pointerId, pulled: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const [x, y] = pointAt(e);
    if (d.mode === "slide") {
      setWant(Math.min(BASE_MAX, Math.max(BASE_MIN, along(x, y))));
      return;
    }
    const dx = d.sx - x;
    const dy = d.sy - y;
    const pull = Math.sqrt(dx * dx + dy * dy) / FULL_PULL;
    if (pull < 0.03 && !d.pulled) return;
    d.pulled = true;
    if (pull >= 0.03 && forwards(side, dx, dy)) setAim([dx, dy]);
    setPower(Math.min(1, Math.max(0.05, pull)));
  }

  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (d.mode === "slide") return;
    const [x, y] = pointAt(e);
    if (!d.pulled) {
      const at = strikerAt(side, pos);
      if (forwards(side, x - at.x, y - at.y)) setAim([x - at.x, y - at.y]);
      return;
    }
    const pull = Math.sqrt((d.sx - x) ** 2 + (d.sy - y) ** 2) / FULL_PULL;
    // Pull back to where you started to change your mind.
    if (pull >= MIN_PULL && forwards(side, d.sx - x, d.sy - y)) shoot(pull);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLCanvasElement>) {
    if (!canShoot || animating) return;
    const sign = e.key === "ArrowLeft" || e.key === "ArrowDown" || e.key === "a" || e.key === "A" ? -1 : 1;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") turnAim(sign * (e.shiftKey ? 0.15 : 1));
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") setPower((p) => Math.min(1, Math.max(0.05, p + sign * 0.05)));
    else if (["a", "A", "d", "D"].includes(e.key)) setWant(Math.min(BASE_MAX, Math.max(BASE_MIN, pos + sign * 2)));
    else if (e.key === "Enter" || e.key === " ") shoot();
    else return;
    e.preventDefault();
  }

  const size = OUT * scale;
  return (
    <div className="space-y-4">
      <div ref={wrap} className="flex w-full justify-center">
        <canvas
          ref={canvas}
          tabIndex={0}
          role="img"
          aria-label={`Carrom board. ${canShoot ? "Drag the striker to place it, then press anywhere and pull back to aim and set power; let go to shoot. Keyboard: A and D slide the striker, Left and Right aim (hold Shift to fine-tune), Up and Down set power, Enter shoots." : "Waiting for the other player."}`}
          className={cn("touch-none rounded-[1.25rem] shadow-clay outline-none focus-visible:ring-3 focus-visible:ring-ring/50", canShoot && !animating ? "cursor-crosshair" : "cursor-default")}
          style={{ width: size, height: size }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (drag.current = null)}
          onKeyDown={onKeyDown}
        />
      </div>

      <Tray state={state} players={players} />

      {canShoot && !animating && (
        <div className="space-y-3 rounded-3xl border border-border bg-card p-4 shadow-clay">
          <label className="flex items-center gap-3 text-sm font-bold">
            <span className="w-14">Striker</span>
            <input
              type="range"
              min={BASE_MIN}
              max={BASE_MAX}
              step={0.5}
              value={pos}
              onChange={(e) => setWant(Number(e.target.value))}
              className="h-11 min-w-0 flex-1 accent-primary"
              aria-label="Striker position"
              aria-valuetext={`${Math.round(((pos - BASE_MIN) / (BASE_MAX - BASE_MIN)) * 100)}% along the line`}
            />
          </label>
          <label className="flex items-center gap-3 text-sm font-bold">
            <span className="w-14">Power</span>
            <input
              type="range"
              min={5}
              max={100}
              value={Math.round(power * 100)}
              onChange={(e) => setPower(Number(e.target.value) / 100)}
              className="h-11 min-w-0 flex-1 accent-primary"
              aria-valuetext={`${Math.round(power * 100)}%`}
            />
            <span className="w-10 text-right tabular-nums">{Math.round(power * 100)}%</span>
          </label>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon-lg" aria-label="Turn aim left" onClick={() => turnAim(-0.5)}>
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Button variant="outline" size="icon-lg" aria-label="Turn aim right" onClick={() => turnAim(0.5)}>
              <ChevronRight aria-hidden="true" />
            </Button>
            <Button size="lg" className="ml-auto flex-1 sm:flex-none" disabled={!canPlace(state, side, pos) && pos !== freePos(state, side)} onClick={() => shoot()}>
              <Target aria-hidden="true" />
              Take Shot
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Men each side still has on the board, and who has the queen. */
function Tray({ state, players }: { state: CarromState; players: BoardProps<CarromState, CarromMove>["players"] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {([0, 1] as Team[]).map((team) => {
        const colour = colourOf(state, team);
        const left = menLeft(state.discs, colour);
        const names = players.filter((_, i) => teamOf(i) === team).map((p) => p.name);
        const holding = state.queen === team || (state.queen === "pending" && teamOf(state.turn) === team);
        return (
          <div key={team} className="flex min-h-11 items-center gap-2 rounded-2xl bg-muted px-3 py-2">
            <span className="truncate text-sm font-bold">{names.join(" & ")}</span>
            <span className="ml-auto flex shrink-0 items-center gap-1" role="img" aria-label={`${left} ${colour} left${holding ? ", and the queen" : ""}`}>
              {state.discs
                .filter((d) => colourOfMan(d.n) === colour)
                .map((d, i) => (
                  <span
                    key={d.n}
                    className={cn("size-3.5 rounded-full border-2", colour === "white" ? "border-[var(--cr-white-edge)] bg-[var(--cr-white)]" : "border-muted-foreground/70 bg-[var(--cr-black)]", i >= left && "opacity-20")}
                  />
                ))}
              {holding && <span className="ml-1 size-3.5 rounded-full border-2 border-[var(--cr-queen-edge)] bg-[var(--cr-queen)]" />}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** A screen direction in board terms, for the side at the bottom. */
function unrotate(side: Side, x: number, y: number): [number, number] {
  const a = (-side * Math.PI) / 2;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawSurface(ctx: CanvasRenderingContext2D, c: Colors) {
  ctx.fillStyle = c.frame;
  ctx.beginPath();
  ctx.roundRect(-FRAME, -FRAME, OUT, OUT, 5);
  ctx.fill();
  ctx.fillStyle = c["frame-edge"];
  ctx.fillRect(-1, -1, BOARD + 2, BOARD + 2);
  ctx.fillStyle = c.wood;
  ctx.fillRect(0, 0, BOARD, BOARD);
  // Faint grain.
  ctx.strokeStyle = c["wood-edge"];
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 0.3;
  for (let i = 1; i < 16; i++) {
    const y = i * 6.2 + Math.sin(i * 2.4) * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(30, y + Math.sin(i) * 2, 65, y - Math.cos(i * 1.7) * 2, BOARD, y + Math.sin(i * 3) * 1.2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  for (const p of POCKETS) {
    ctx.fillStyle = c.pocket;
    disc(ctx, p.x, p.y, POCKET_R);
  }

  const mid = BOARD / 2;
  for (let side = 0; side < 4; side++) {
    ctx.save();
    ctx.translate(mid, mid);
    ctx.rotate((side * Math.PI) / 2);
    ctx.translate(-mid, -mid);
    // Baseline: two lines with a coloured circle at each end.
    ctx.strokeStyle = c.line;
    const y = BOARD - BASE;
    ctx.lineWidth = 0.7;
    line(ctx, BASE_MIN - 3, y + STRIKER_R, BASE_MAX + 3, y + STRIKER_R);
    ctx.lineWidth = 0.35;
    line(ctx, BASE_MIN - 3, y - STRIKER_R, BASE_MAX + 3, y - STRIKER_R);
    for (const x of [BASE_MIN - 3, BASE_MAX + 3]) {
      ctx.fillStyle = c.accent;
      disc(ctx, x, y, STRIKER_R);
      ctx.lineWidth = 0.4;
      ring(ctx, x, y, STRIKER_R);
    }
    // Corner arrow, pointing at the pocket.
    ctx.lineWidth = 0.4;
    line(ctx, 32, 32, 11, 11);
    line(ctx, 11, 11, 14.5, 11.8);
    line(ctx, 11, 11, 11.8, 14.5);
    ctx.beginPath();
    ctx.arc(32, 32, 4, Math.PI * 1.45, Math.PI * 1.05, false);
    ctx.stroke();
    ctx.restore();
  }

  // Centre: two circles and an eight-petal flower.
  ctx.strokeStyle = c.line;
  ctx.lineWidth = 0.6;
  ring(ctx, mid, mid, 12.5);
  ctx.lineWidth = 0.3;
  ring(ctx, mid, mid, 11.4);
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.translate(mid, mid);
    ctx.rotate((i * Math.PI) / 4);
    ctx.fillStyle = i % 2 ? c.line : c.accent;
    ctx.beginPath();
    ctx.moveTo(0, -2.4);
    ctx.quadraticCurveTo(2, -6.5, 0, -10.6);
    ctx.quadraticCurveTo(-2, -6.5, 0, -2.4);
    ctx.fill();
    ctx.restore();
  }
}

function drawDisc(ctx: CanvasRenderingContext2D, c: Colors, n: number, x: number, y: number, lx: number, ly: number) {
  const kind = n === 0 ? "striker" : n === 1 ? "queen" : colourOfMan(n)!;
  const r = n === 0 ? STRIKER_R : MAN_R;
  ctx.fillStyle = "rgba(20, 10, 5, 0.3)";
  disc(ctx, x - lx * 0.8, y - ly * 0.8, r);
  ctx.fillStyle = c[`${kind}-edge`];
  disc(ctx, x, y, r);
  ctx.fillStyle = c[kind];
  disc(ctx, x, y, r * 0.86);
  // Turned rings, like a real carrom man.
  ctx.strokeStyle = c[`${kind}-edge`];
  ctx.lineWidth = 0.22;
  ring(ctx, x, y, r * 0.6);
  ring(ctx, x, y, r * 0.32);
  if (kind === "striker") {
    // A panda face on the striker, upright for whoever is looking.
    ctx.fillStyle = c["striker-edge"];
    const [rx, ry] = [-ly, lx];
    const n1 = Math.sqrt(lx * lx + ly * ly);
    for (const s of [-1, 1]) disc(ctx, x + ((rx * s * 0.9 + lx * 0.7) / n1) * r * 0.42, y + ((ry * s * 0.9 + ly * 0.7) / n1) * r * 0.42, r * 0.2);
  }
  const g = ctx.createRadialGradient(x + lx * r * 0.7, y + ly * r * 0.7, 0, x, y, r);
  g.addColorStop(0, "rgba(255, 255, 255, 0.4)");
  g.addColorStop(0.6, "rgba(255, 255, 255, 0)");
  g.addColorStop(1, "rgba(0, 0, 0, 0.18)");
  ctx.fillStyle = g;
  disc(ctx, x, y, r);
}

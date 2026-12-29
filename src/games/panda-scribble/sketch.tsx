"use client";

import { useEffect, useRef } from "react";
import { Eraser, Trash2, Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { COLORS, PAD_MAX, SIZES, type Stroke } from "./room";

/** The brush colours offered (the last colour in COLORS is paper white, used as an eraser). */
export const PEN_COLORS = [0, 1, 2, 3, 4, 5, 6, 7];
export const ERASER = COLORS.length - 1;
export const BRUSH = 1;

const NAMES = ["Black", "Red", "Orange", "Yellow", "Green", "Blue", "Purple", "Brown", "Eraser"];

function paint(g: CanvasRenderingContext2D, w: number, h: number, strokes: Stroke[]) {
  g.clearRect(0, 0, w, h);
  const sx = w / PAD_MAX;
  const sy = h / PAD_MAX;
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const st of strokes) {
    const p = st.p;
    g.strokeStyle = COLORS[st.c];
    g.fillStyle = COLORS[st.c];
    const lw = (SIZES[st.s] * w) / 640;
    g.lineWidth = lw;
    if (p.length <= 2) {
      g.beginPath();
      g.arc(p[0] * sx, p[1] * sy, lw / 2, 0, Math.PI * 2);
      g.fill();
      continue;
    }
    g.beginPath();
    g.moveTo(p[0] * sx, p[1] * sy);
    // Smooth through the midpoints.
    for (let i = 2; i < p.length - 2; i += 2) {
      const mx = ((p[i] + p[i + 2]) / 2) * sx;
      const my = ((p[i + 1] + p[i + 3]) / 2) * sy;
      g.quadraticCurveTo(p[i] * sx, p[i + 1] * sy, mx, my);
    }
    g.lineTo(p[p.length - 2] * sx, p[p.length - 1] * sy);
    g.stroke();
  }
}

/**
 * A 4:3 drawing pad on paper. Shows `strokes`; when `canDraw`, a pointer
 * draws with `color`: `onStart` gets the first point, `onMore` gets further
 * points in small batches (about every 50 ms) while the pen moves.
 */
export function Sketch({
  strokes,
  canDraw,
  color,
  onStart,
  onMore,
  label,
  className,
}: {
  strokes: Stroke[];
  canDraw: boolean;
  color: number;
  onStart?: (stroke: Stroke) => void;
  onMore?: (points: number[]) => void;
  label: string;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef<Stroke | null>(null);
  const shown = useRef(strokes);
  // Callbacks and colour in refs, so a re-render mid-stroke doesn't re-attach the listeners.
  const cb = useRef({ onStart, onMore, color });
  useEffect(() => {
    cb.current = { onStart, onMore, color };
  });

  useEffect(() => {
    shown.current = strokes;
    const c = ref.current;
    if (!c) return;
    const g = c.getContext("2d");
    if (g) paint(g, c.width, c.height, live.current && !strokes.includes(live.current) ? [...strokes, live.current] : strokes);
  }, [strokes]);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(c.clientWidth * dpr);
      const h = Math.round(c.clientHeight * dpr);
      if (c.width === w && c.height === h) return;
      c.width = w;
      c.height = h;
      const g = c.getContext("2d");
      if (g) paint(g, w, h, shown.current);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = ref.current;
    if (!c || !canDraw) return;
    let pending: number[] = [];
    let timer = 0;
    let pointer: number | null = null;
    const at = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      const x = Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * PAD_MAX);
      const y = Math.round(Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) * PAD_MAX);
      return [x, y];
    };
    const flush = () => {
      timer = 0;
      if (pending.length) {
        cb.current.onMore?.(pending);
        pending = [];
      }
    };
    const redraw = () => {
      const g = c.getContext("2d");
      if (g && live.current) paint(g, c.width, c.height, [...shown.current, live.current]);
    };
    const down = (e: PointerEvent) => {
      if (pointer !== null) return;
      e.preventDefault();
      pointer = e.pointerId;
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        // Drawing still works.
      }
      const p = at(e);
      const col = cb.current.color;
      live.current = { c: col, s: BRUSH, p: [...p] };
      cb.current.onStart?.({ c: col, s: BRUSH, p: [...p] });
      redraw();
    };
    const move = (e: PointerEvent) => {
      if (pointer !== e.pointerId || !live.current) return;
      const [x, y] = at(e);
      const lp = live.current.p;
      // Skip points too close to the last one.
      if (Math.hypot(x - lp[lp.length - 2], y - lp[lp.length - 1]) < 4) return;
      lp.push(x, y);
      pending.push(x, y);
      if (pending.length >= 380) flush();
      if (!timer) timer = window.setTimeout(flush, 50);
      redraw();
    };
    const up = (e: PointerEvent) => {
      if (pointer !== e.pointerId) return;
      pointer = null;
      window.clearTimeout(timer);
      flush();
      live.current = null;
    };
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    return () => {
      window.clearTimeout(timer);
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("pointercancel", up);
    };
  }, [canDraw]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      className={cn("bp-sc-paper block aspect-[4/3] w-full touch-none select-none rounded-2xl", canDraw && "cursor-crosshair", className)}
    />
  );
}

/** Colours, undo and clear for the drawer. */
export function Tools({ color, setColor, onUndo, onClear, disabled }: { color: number; setColor: (c: number) => void; onUndo: () => void; onClear: () => void; disabled?: boolean }) {
  const swatch = "relative size-11 shrink-0 rounded-full border-2 outline-none transition-transform duration-100 focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:scale-110 aria-checked:border-foreground";
  return (
    <div className="flex flex-wrap items-center justify-center gap-2" role="toolbar" aria-label="Drawing tools">
      <div role="radiogroup" aria-label="Colour" className="flex flex-wrap justify-center gap-1.5">
        {PEN_COLORS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={NAMES[c]} disabled={disabled} onClick={() => setColor(c)} className={cn(swatch, "border-border")} style={{ background: COLORS[c] }} />
        ))}
        <button type="button" role="radio" aria-checked={color === ERASER} aria-label="Eraser" disabled={disabled} onClick={() => setColor(ERASER)} className={cn(swatch, "flex items-center justify-center border-border bg-card")}>
          <Eraser className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className="flex gap-1.5">
        <button type="button" aria-label="Undo" disabled={disabled} onClick={onUndo} className="flex size-11 items-center justify-center rounded-full border border-border bg-card outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50">
          <Undo2 className="size-5" aria-hidden="true" />
        </button>
        <button type="button" aria-label="Clear" disabled={disabled} onClick={onClear} className="flex size-11 items-center justify-center rounded-full border border-border bg-card outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50">
          <Trash2 className="size-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

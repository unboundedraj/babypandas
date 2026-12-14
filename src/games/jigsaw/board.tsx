"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { classesFor, type PlayerColor } from "../colors";
import { cn } from "@/lib/utils";
import { playSound } from "@/lib/sound";
import { AREA, BOARD, cellSize, tabSize, type JigsawState, type Point } from "./engine";

export const AREA_W = AREA.x1 - AREA.x0;
export const AREA_H = AREA.y1 - AREA.y0;

export interface Holder {
  name: string;
  color: PlayerColor;
}

export interface PuzzleBoardProps {
  state: JigsawState;
  urls: string[] | null;
  /** The whole picture (for the faint copy and Peek). */
  source: string | null;
  ghost: boolean;
  peek: boolean;
  /** No moves allowed (countdown, finished, spectating). */
  disabled?: boolean;
  onDrop(i: number, to: Point): void;
  /** A drag started (rooms: ask the server to hold the piece). */
  onGrab?(i: number): void;
  /** Live drag position (rooms: shown to the others). */
  onDragMove?(i: number, to: Point): void;
  /** Pieces someone else is holding: shown with their name, not draggable. */
  heldBy?: Record<number, Holder | undefined>;
  /** Live positions of pieces others are dragging. */
  remote?: Record<number, Point | undefined>;
  loadingLabel?: string;
}

interface PieceProps {
  i: number;
  url: string;
  x: number;
  y: number;
  z: number;
  placed: boolean;
  locked: boolean;
  holder?: Holder;
  selected: boolean;
  scale: number;
  w: number;
  h: number;
  t: number;
  onPointerDown(i: number, e: React.PointerEvent<HTMLButtonElement>): void;
  onPointerMove(e: React.PointerEvent<HTMLButtonElement>): void;
  onPointerUp(e: React.PointerEvent<HTMLButtonElement>): void;
  onClick(i: number, e: React.MouseEvent<HTMLButtonElement>): void;
  onKeyDown(i: number, e: React.KeyboardEvent<HTMLButtonElement>): void;
}

const Piece = memo(function Piece({ i, url, x, y, z, placed, locked, holder, selected, scale, w, h, t, ...handlers }: PieceProps) {
  const inert = placed || locked;
  return (
    <button
      type="button"
      aria-label={placed ? `Piece ${i + 1}, placed` : holder ? `Piece ${i + 1}, held by ${holder.name}` : `Piece ${i + 1}${selected ? ", selected" : ""}`}
      aria-disabled={inert || undefined}
      tabIndex={inert ? -1 : 0}
      onPointerDown={(e) => handlers.onPointerDown(i, e)}
      onPointerMove={handlers.onPointerMove}
      onPointerUp={handlers.onPointerUp}
      onPointerCancel={handlers.onPointerUp}
      onClick={(e) => handlers.onClick(i, e)}
      onKeyDown={(e) => handlers.onKeyDown(i, e)}
      className={cn(
        "absolute top-0 left-0 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/70",
        inert ? "pointer-events-none" : "cursor-grab touch-none active:cursor-grabbing",
        selected && "ring-4 ring-primary ring-offset-2 ring-offset-transparent",
      )}
      style={{
        width: (w + 2 * t) * scale,
        height: (h + 2 * t) * scale,
        transform: `translate(${(x - t - AREA.x0) * scale}px, ${(y - t - AREA.y0) * scale}px)`,
        zIndex: placed ? 1 : holder ? 5000 : z,
        filter: placed ? undefined : "drop-shadow(0 3px 4px rgb(0 0 0 / 0.25))",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" draggable={false} className={cn("pointer-events-none size-full select-none", placed && "bp-snap", holder && "opacity-90")} />
      {holder && (
        <span
          className={cn(
            "pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded-full px-2 py-0.5 text-[0.65rem] font-bold whitespace-nowrap text-white shadow-clay dark:text-[oklch(0.17_0.02_265)]",
            classesFor(holder.color).bg,
          )}
        >
          {holder.name}
        </span>
      )}
    </button>
  );
});

/** The play area: the box, the loose pieces, drag/tap/keyboard input, Peek. */
export function PuzzleBoard({ state, urls, source, ghost, peek, disabled, onDrop, onGrab, onDragMove, heldBy, remote, loadingLabel }: PuzzleBoardProps) {
  const areaRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [z, setZ] = useState<Record<number, number>>({});
  const [drag, setDrag] = useState<{ i: number; x: number; y: number } | null>(null);
  // Where a piece was dropped, until the next state (from the server) arrives.
  const [pending, setPending] = useState<{ base: JigsawState; i: number; to: Point } | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const dragRef = useRef<{ i: number; pointerId: number; sx: number; sy: number; origin: Point; moved: boolean } | null>(null);
  const suppressClickUntil = useRef(0);
  const zTop = useRef(10);
  const stateRef = useRef(state);
  const pendingRef = useRef(pending);
  useEffect(() => {
    stateRef.current = state;
    pendingRef.current = pending;
  }, [state, pending]);

  // Where piece i is shown now: a drop still waiting for the server counts.
  const shownPos = useCallback((i: number): Point => {
    const s = stateRef.current;
    const p = pendingRef.current;
    return p && p.base === s && p.i === i ? p.to : s.pos[i];
  }, []);

  const { w, h } = cellSize(state);
  const t = tabSize(state);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / AREA_W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const bringToFront = useCallback((i: number) => {
    zTop.current += 1;
    const top = zTop.current;
    setZ((prev) => ({ ...prev, [i]: top }));
  }, []);

  const finishDrop = useCallback(
    (i: number, to: Point) => {
      const next = { base: stateRef.current, i, to };
      pendingRef.current = next;
      setPending(next);
      onDrop(i, to);
    },
    [onDrop],
  );

  const blocked = useCallback((i: number) => disabled || stateRef.current.placedBy[i] !== null || Boolean(heldBy?.[i]), [disabled, heldBy]);

  const onPointerDown = useCallback(
    (i: number, e: React.PointerEvent<HTMLButtonElement>) => {
      if (blocked(i) || e.button > 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { i, pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, origin: shownPos(i), moved: false };
      bringToFront(i);
    },
    [blocked, bringToFront, shownPos],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== e.pointerId) return;
      const dx = e.clientX - d.sx;
      const dy = e.clientY - d.sy;
      if (!d.moved && Math.hypot(dx, dy) < 4) return;
      if (!d.moved) {
        playSound("tap");
        onGrab?.(d.i);
      }
      d.moved = true;
      const to = { x: d.origin.x + dx / scale, y: d.origin.y + dy / scale };
      setDrag({ i: d.i, ...to });
      onDragMove?.(d.i, to);
    },
    [onDragMove, onGrab, scale],
  );

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== e.pointerId) return;
      dragRef.current = null;
      setDrag(null);
      if (!d.moved) return;
      suppressClickUntil.current = performance.now() + 250;
      const to = { x: d.origin.x + (e.clientX - d.sx) / scale, y: d.origin.y + (e.clientY - d.sy) / scale };
      // A cancelled pointer still drops where it was, so the piece is never stuck "held".
      finishDrop(d.i, to);
    },
    [finishDrop, scale],
  );

  // A click without dragging selects the piece (tap, then tap where it goes).
  const onPieceClick = useCallback(
    (i: number, e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (performance.now() < suppressClickUntil.current || blocked(i)) return;
      setSelected((s) => (s === i ? null : i));
    },
    [blocked],
  );

  const onPieceKey = useCallback(
    (i: number, e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (blocked(i)) return;
      const { w: cw, h: ch } = cellSize(stateRef.current);
      const step = e.shiftKey ? null : 6;
      const delta: Record<string, Point> = {
        ArrowLeft: { x: -(step ?? cw), y: 0 },
        ArrowRight: { x: step ?? cw, y: 0 },
        ArrowUp: { x: 0, y: -(step ?? ch) },
        ArrowDown: { x: 0, y: step ?? ch },
      };
      const d = delta[e.key];
      if (!d) return;
      e.preventDefault();
      bringToFront(i);
      const from = shownPos(i);
      finishDrop(i, { x: from.x + d.x, y: from.y + d.y });
    },
    [blocked, bringToFront, finishDrop, shownPos],
  );

  function onAreaClick(e: React.MouseEvent<HTMLDivElement>) {
    if (selected === null || !areaRef.current || blocked(selected)) return;
    const rect = areaRef.current.getBoundingClientRect();
    bringToFront(selected);
    finishDrop(selected, { x: (e.clientX - rect.left) / scale + AREA.x0 - w / 2, y: (e.clientY - rect.top) / scale + AREA.y0 - h / 2 });
    setSelected(null);
  }

  const boardStyle = useMemo(
    () => ({ left: -AREA.x0 * scale, top: -AREA.y0 * scale, width: BOARD.w * scale, height: BOARD.h * scale }),
    [scale],
  );

  return (
    <div className="mx-auto w-full" style={{ maxWidth: `min(100%, calc((100svh - 13rem) * ${AREA_W / AREA_H}))` }}>
      <div
        ref={areaRef}
        onClick={onAreaClick}
        className="relative w-full touch-pan-y overflow-hidden rounded-[2rem] border border-border bg-muted/50 shadow-clay select-none"
        style={{ aspectRatio: `${AREA_W} / ${AREA_H}` }}
      >
        <div className="absolute rounded-lg border-2 border-dashed border-foreground/25 bg-card" style={boardStyle}>
          {ghost && source && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={source} alt="" className="size-full rounded-md object-cover opacity-20" draggable={false} />
          )}
        </div>

        {urls ? (
          state.pos.map((p, i) => {
            const placed = state.placedBy[i] !== null;
            const pos =
              drag?.i === i ? drag : !placed && pending && pending.base === state && pending.i === i ? pending.to : (!placed && remote?.[i]) || p;
            return (
              <Piece
                key={`${state.seed}-${i}`}
                i={i}
                url={urls[i]}
                x={pos.x}
                y={pos.y}
                z={z[i] ?? 10}
                placed={placed}
                locked={Boolean(disabled)}
                holder={placed ? undefined : heldBy?.[i]}
                selected={selected === i}
                scale={scale}
                w={w}
                h={h}
                t={t}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onClick={onPieceClick}
                onKeyDown={onPieceKey}
              />
            );
          })
        ) : (
          <p className="absolute inset-x-0 bottom-[20%] text-center text-sm font-bold text-muted-foreground" aria-live="polite">
            {loadingLabel ?? "Cutting the pieces…"}
          </p>
        )}

        {peek && source && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={source} alt="The finished picture" className="pointer-events-none absolute z-[9999] rounded-lg object-cover shadow-clay-lift" style={boardStyle} />
        )}
      </div>
    </div>
  );
}

/** "Hold to Peek" button props (works with mouse, touch and keyboard). */
export function peekHandlers(setPeek: (v: boolean) => void) {
  return {
    onPointerDown: () => setPeek(true),
    onPointerUp: () => setPeek(false),
    onPointerLeave: () => setPeek(false),
    onKeyDown: (e: React.KeyboardEvent) => (e.key === " " || e.key === "Enter") && setPeek(true),
    onKeyUp: () => setPeek(false),
  };
}

"use client";

import { useEffect, useState } from "react";
import { Dices } from "lucide-react";
import { Button } from "@/components/ui/button";
import { classesFor } from "@/games/colors";
import { cn } from "@/lib/utils";
import { Die } from "../ludo/board";
import type { BoardProps } from "../types";
import { LADDERS, SNAKES, snlEngine as engine, type SnlMove, type SnlState } from "./engine";

type Props = BoardProps<SnlState, SnlMove>;
type Pt = [number, number];

/** How long one square's hop and a climb or slide take, in ms. */
export const HOP_MS = 150;
export const SLIDE_MS = 650;

/** The centre of square n (1–100), snaking from the bottom left; 0 is the start strip below. */
function point(n: number, seat = 0): Pt {
  if (n <= 0) return [8 + seat * 9, 106];
  const row = Math.floor((n - 1) / 10);
  const col = row % 2 === 0 ? (n - 1) % 10 : 9 - ((n - 1) % 10);
  return [col * 10 + 5, (9 - row) * 10 + 5];
}

const SNAKE_STYLES = ["stroke-[var(--sn-snake-1)]", "stroke-[var(--sn-snake-2)]", "stroke-[var(--sn-snake-3)]"];
const SNAKE_FILLS = ["fill-[var(--sn-snake-1)]", "fill-[var(--sn-snake-2)]", "fill-[var(--sn-snake-3)]"];

/** A snake's body: an S-curve from head to tail. */
function snakePath(head: number, tail: number) {
  const [x1, y1] = point(head);
  const [x2, y2] = point(tail);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * Math.min(9, len / 3);
  const ny = (dx / len) * Math.min(9, len / 3);
  return `M${x1} ${y1}C${x1 + dx / 3 + nx} ${y1 + dy / 3 + ny} ${x1 + (2 * dx) / 3 - nx} ${y1 + (2 * dy) / 3 - ny} ${x2} ${y2}`;
}

/** The same S-curve as a point at t (0–1), so a sliding token follows the snake. */
function onSnake(head: number, tail: number, t: number): Pt {
  const [x1, y1] = point(head);
  const [x2, y2] = point(tail);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * Math.min(9, len / 3);
  const ny = (dx / len) * Math.min(9, len / 3);
  const p: Pt[] = [
    [x1, y1],
    [x1 + dx / 3 + nx, y1 + dy / 3 + ny],
    [x1 + (2 * dx) / 3 - nx, y1 + (2 * dy) / 3 - ny],
    [x2, y2],
  ];
  const u = 1 - t;
  return [0, 1].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]) as Pt;
}

export function SnlBoard({ state, players, onMove, me, interactive = true }: Props) {
  const seat = state.turn;
  const mine = me === undefined ? !players[seat]?.isBot : me === state.players[seat];
  const canRoll = interactive && state.winner === null && mine;

  // Replay the newest roll: hop square by square, then climb or slide.
  const last = state.last;
  const [shown, setShown] = useState(state.moves);
  const [now, setNow] = useState(0);
  const playing = last !== null && shown !== state.moves;
  useEffect(() => {
    if (!playing || !last) return;
    const hops = last.landed - last.from;
    const total = hops * HOP_MS + (last.via ? SLIDE_MS : 0) + 120;
    const t0 = performance.now();
    let raf = 0;
    const tick = () => {
      const t = performance.now() - t0;
      setNow(t);
      if (t >= total) setShown(state.moves);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [last, playing, state.moves]);

  const where = (s: number): Pt => {
    if (!playing || !last || s !== last.by) return point(state.at[s], s);
    const hops = last.landed - last.from;
    const k = Math.min(hops, Math.floor(now / HOP_MS));
    if (k < hops) {
      // A little hop between squares.
      const a = point(last.from + k, s);
      const b = point(last.from + k + 1, s);
      const f = (now - k * HOP_MS) / HOP_MS;
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - Math.sin(f * Math.PI) * 3];
    }
    if (!last.via) return point(last.landed, s);
    const f = Math.min(1, (now - hops * HOP_MS) / SLIDE_MS);
    if (last.via === "snake") return onSnake(last.landed, last.to, f);
    const a = point(last.landed);
    const b = point(last.to);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  };

  return (
    <div className="space-y-4">
      <svg viewBox="-2 -2 104 114" className="mx-auto block w-full max-w-[min(100%,calc(100svh-17rem))]" role="img" aria-label={`Snakes and ladders board. ${players.map((p, s) => `${p.name} on ${state.at[s] || "start"}`).join(", ")}.`}>
        <rect x="-2" y="-2" width="104" height="104" rx="3" className="fill-[var(--sn-frame)]" />
        {Array.from({ length: 100 }, (_, i) => {
          const n = i + 1;
          const [x, y] = point(n);
          return (
            <g key={n}>
              <rect x={x - 5} y={y - 5} width="10" height="10" className={(Math.floor(i / 10) + i) % 2 ? "fill-[var(--sn-a)]" : "fill-[var(--sn-b)]"} />
              <text x={x - 4} y={y - 1.8} fontSize="2.6" fontWeight="800" className="fill-[var(--sn-num)] opacity-80">
                {n}
              </text>
            </g>
          );
        })}
        <text x="95" y="9" fontSize="3.2" textAnchor="middle" className="fill-[var(--sn-ink)]">★</text>
        {/* Ladders. */}
        {Object.entries(LADDERS).map(([foot, top]) => {
          const [x1, y1] = point(Number(foot));
          const [x2, y2] = point(top);
          const dx = x2 - x1;
          const dy = y2 - y1;
          const len = Math.hypot(dx, dy);
          const ox = (-dy / len) * 2.3;
          const oy = (dx / len) * 2.3;
          const rungs = Math.floor(len / 4.5);
          return (
            <g key={foot} strokeLinecap="round" className="stroke-[var(--sn-ladder)]">
              <line x1={x1 + ox} y1={y1 + oy} x2={x2 + ox} y2={y2 + oy} strokeWidth="1.2" />
              <line x1={x1 - ox} y1={y1 - oy} x2={x2 - ox} y2={y2 - oy} strokeWidth="1.2" />
              {Array.from({ length: rungs }, (_, k) => {
                const f = (k + 0.7) / (rungs + 0.4);
                return <line key={k} x1={x1 + dx * f + ox} y1={y1 + dy * f + oy} x2={x1 + dx * f - ox} y2={y1 + dy * f - oy} strokeWidth="0.8" />;
              })}
            </g>
          );
        })}
        {/* Snakes. */}
        {Object.entries(SNAKES).map(([head, tail], i) => {
          const d = snakePath(Number(head), tail);
          const [hx, hy] = point(Number(head));
          return (
            <g key={head} strokeLinecap="round" fill="none">
              <path d={d} strokeWidth="3.4" className="stroke-[var(--sn-ink)]" opacity="0.35" />
              <path d={d} strokeWidth="2.6" className={SNAKE_STYLES[i % 3]} />
              <path d={d} strokeWidth="0.7" strokeDasharray="0.8 1.6" className="stroke-[var(--sn-ink)]" opacity="0.35" />
              <ellipse cx={hx} cy={hy} rx="2.2" ry="1.8" className={SNAKE_FILLS[i % 3]} />
              <circle cx={hx - 0.8} cy={hy - 0.5} r="0.45" className="fill-[var(--sn-ink)]" />
              <circle cx={hx + 0.8} cy={hy - 0.5} r="0.45" className="fill-[var(--sn-ink)]" />
            </g>
          );
        })}
        <text x="1" y="107.5" fontSize="3" fontWeight="800" className="fill-muted-foreground">Start</text>
        {/* Tokens: the one moving last, on top. */}
        {players
          .map((p, s) => ({ p, s }))
          .sort((a, b) => (a.s === last?.by ? 1 : 0) - (b.s === last?.by ? 1 : 0))
          .map(({ p, s }) => {
            const [x, y] = where(s);
            const sharing = players.filter((_, o) => o !== s && state.at[o] === state.at[s] && state.at[s] > 0).length;
            const off = sharing ? (s - (players.length - 1) / 2) * 1.6 : 0;
            return (
              <g key={p.id} transform={`translate(${x + off} ${y})`}>
                <ellipse cy="2.4" rx="2.4" ry="0.9" className="fill-black/25" />
                <circle r="2.6" strokeWidth="0.5" className={cn(classesFor(p.color).fill, "stroke-[var(--sn-ink)]")} />
                <circle cx="-0.8" cy="-0.9" r="0.7" className="fill-white/70" />
              </g>
            );
          })}
      </svg>

      <div className="flex items-center justify-center gap-4 rounded-3xl border border-border bg-card p-4 shadow-clay">
        <Die value={last?.die ?? null} rolling={playing} className="size-16" />
        {canRoll && !playing ? (
          <Button size="lg" onClick={() => engine.isValidMove(state, { type: "roll" }, state.players[seat]) && onMove({ type: "roll" })}>
            <Dices aria-hidden="true" />
            Roll Die
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">{state.winner !== null ? "Game over." : playing ? "Moving…" : `Waiting for ${players[seat]?.name}…`}</p>
        )}
      </div>
    </div>
  );
}

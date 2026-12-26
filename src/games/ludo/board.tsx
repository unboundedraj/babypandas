"use client";

import { useEffect, useMemo, useState } from "react";
import { Dices } from "lucide-react";
import { Button } from "@/components/ui/button";
import { classesFor } from "@/games/colors";
import { cn } from "@/lib/utils";
import type { BoardProps } from "../types";
import { HOME, SAFE, ludoEngine as engine, movable, type LudoMove, type LudoState } from "./engine";

type Props = BoardProps<LudoState, LudoMove>;
type Pt = [number, number];

/** The 52 track squares for the corner-0 player, from their start square, as grid cells. */
const TRACK_CELLS: Pt[] = (() => {
  const out: Pt[] = [];
  const run = (c: number, r: number, dc: number, dr: number, n: number) => {
    for (let i = 0; i < n; i++) out.push([c + dc * i, r + dr * i]);
  };
  run(1, 6, 1, 0, 5);
  run(6, 5, 0, -1, 6);
  run(7, 0, 0, 0, 1);
  run(8, 0, 0, 1, 6);
  run(9, 6, 1, 0, 6);
  run(14, 7, 0, 0, 1);
  run(14, 8, -1, 0, 6);
  run(8, 9, 0, 1, 6);
  run(7, 14, 0, 0, 1);
  run(6, 14, 0, -1, 6);
  run(5, 8, -1, 0, 6);
  run(0, 7, 0, 0, 1);
  run(0, 6, 0, 0, 1);
  return out;
})();

/** A point on the 15×15 board, turned a quarter clockwise `k` times about the middle. */
function turn([x, y]: Pt, k: number): Pt {
  let p: Pt = [x, y];
  for (let i = 0; i < k % 4; i++) p = [15 - p[1], p[0]];
  return p;
}
const centre = ([c, r]: Pt): Pt => [c + 0.5, r + 0.5];

/** Where a token with this progress stands, as a point on the board. */
function pointFor(corner: number, progress: number, token: number): Pt {
  if (progress < 0) {
    const slots: Pt[] = [
      [1.8, 1.8],
      [4.2, 1.8],
      [1.8, 4.2],
      [4.2, 4.2],
    ];
    return turn(slots[token], corner);
  }
  if (progress <= 50) return centre(TRACK_CELLS[(corner * 13 + progress) % 52]);
  if (progress < HOME) return turn(centre([progress - 50, 7]), corner);
  // Finished: in this colour's triangle of the centre.
  const spots: Pt[] = [
    [6.35, 6.95],
    [6.35, 7.65],
    [6.85, 6.75],
    [6.85, 7.85],
  ];
  return turn(spots[token], corner);
}

const PIP: Record<number, Pt[]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

export function Die({ value, rolling, className }: { value: number | null; rolling?: boolean; className?: string }) {
  return (
    <svg viewBox="-6 -6 12 12" className={cn("block", rolling && "bp-die-roll", className)} role="img" aria-label={value ? `Die showing ${value}` : "Die"}>
      <rect x="-5.5" y="-5.5" width="11" height="11" rx="2.4" strokeWidth="0.6" className="fill-card stroke-foreground/30" />
      {(PIP[value ?? 0] ?? []).map(([x, y], i) => (
        <circle key={i} cx={x * 2.6} cy={y * 2.6} r="1.05" className={value === 6 ? "fill-highlight" : "fill-foreground"} />
      ))}
    </svg>
  );
}

export function LudoBoard({ state, players, onMove, me, interactive = true }: Props) {
  const seat = state.turn;
  const mine = me === undefined ? !players[seat]?.isBot : me === state.players[seat];
  const canAct = interactive && state.phase !== "over" && mine;
  const colourOfCorner = (corner: number) => {
    const s = state.corner.indexOf(corner);
    return s >= 0 ? players[s]?.color : null;
  };

  // A move slides the token square by square; the newest roll tumbles the die.
  const [step, setStep] = useState<{ key: number; n: number }>({ key: state.moves, n: 0 });
  const last = state.last;
  const sliding = last?.kind === "move" ? last : null;
  const span = sliding ? (sliding.from < 0 ? 1 : sliding.to - sliding.from) : 0;
  const n = step.key === state.moves ? step.n : 0;
  useEffect(() => {
    if (!sliding) return;
    if (n >= span) return;
    const t = window.setTimeout(() => setStep({ key: state.moves, n: n + 1 }), 110);
    return () => window.clearTimeout(t);
  }, [n, sliding, span, state.moves]);
  const [rolledAt, setRolledAt] = useState(state.moves);
  const tumbling = last?.kind === "roll" && rolledAt !== state.moves;
  useEffect(() => {
    if (last?.kind !== "roll") return;
    const t = window.setTimeout(() => setRolledAt(state.moves), 450);
    return () => window.clearTimeout(t);
  }, [last, state.moves]);

  const options = useMemo(() => (state.phase === "move" && canAct ? movable(state, seat, state.die!) : []), [state, seat, canAct]);
  const tokens = useMemo(() => {
    const out: { seat: number; token: number; p: Pt; movable: boolean }[] = [];
    state.tokens.forEach((list, s) =>
      list.forEach((progress, t) => {
        let pr = progress;
        // While sliding, the moving token walks from where it was.
        if (sliding && s === sliding.by && t === sliding.token && n < span) pr = sliding.from < 0 ? -1 : sliding.from + n;
        out.push({ seat: s, token: t, p: pointFor(state.corner[s], pr, t), movable: s === seat && options.includes(t) });
      }),
    );
    // Tokens sharing a square fan out a little.
    const seen = new Map<string, number>();
    for (const tk of out) {
      const key = `${tk.p[0].toFixed(2)},${tk.p[1].toFixed(2)}`;
      const k = seen.get(key) ?? 0;
      seen.set(key, k + 1);
      if (k) tk.p = [tk.p[0] + (k % 2 ? 0.22 : -0.22) * Math.ceil(k / 2), tk.p[1] - 0.12 * k];
    }
    return out;
  }, [state.tokens, state.corner, sliding, n, span, seat, options]);

  return (
    <div className="space-y-4">
      <svg viewBox="0 0 15 15" className="mx-auto block w-full max-w-[min(100%,calc(100svh-16rem))] rounded-[1.25rem] shadow-clay" role="group" aria-label="Ludo board">
        <rect width="15" height="15" rx="0.6" className="fill-[var(--lu-board)]" />
        {/* Bases. */}
        {[0, 1, 2, 3].map((corner) => {
          const colour = colourOfCorner(corner);
          const [ax, ay] = turn([0, 0], corner);
          const [bx, by] = turn([6, 6], corner);
          const fill = colour ? classesFor(colour).fill : "fill-muted";
          return (
            <g key={corner}>
              <rect x={Math.min(ax, bx)} y={Math.min(ay, by)} width="6" height="6" rx="0.5" className={fill} />
              {(() => {
                const [cx, cy] = turn([3, 3], corner);
                return <rect x={cx - 2.2} y={cy - 2.2} width="4.4" height="4.4" rx="0.7" className="fill-[var(--lu-board)]" />;
              })()}
            </g>
          );
        })}
        {/* Track squares. */}
        {TRACK_CELLS.map(([c, r], i) => {
          const startOf = SAFE.includes(i) && i % 13 === 0 ? i / 13 : -1;
          const colour = startOf >= 0 ? colourOfCorner(startOf) : null;
          return (
            <g key={i}>
              <rect x={c + 0.04} y={r + 0.04} width="0.92" height="0.92" rx="0.14" className={colour ? classesFor(colour).fill : "fill-[var(--lu-square)]"} strokeWidth="0.04" stroke="var(--lu-line)" />
              {SAFE.includes(i) && i % 13 !== 0 && <Star x={c + 0.5} y={r + 0.5} />}
            </g>
          );
        })}
        {/* Home columns. */}
        {[0, 1, 2, 3].map((corner) => {
          const colour = colourOfCorner(corner);
          return [1, 2, 3, 4, 5].map((c) => {
            const [x, y] = turn(centre([c, 7]), corner);
            return <rect key={`${corner}-${c}`} x={x - 0.46} y={y - 0.46} width="0.92" height="0.92" rx="0.14" className={colour ? classesFor(colour).fill : "fill-[var(--lu-square)]"} opacity={colour ? 0.85 : 1} />;
          });
        })}
        {/* The centre: four triangles. */}
        {[0, 1, 2, 3].map((corner) => {
          const colour = colourOfCorner(corner);
          const pts = [turn([6, 6], corner), turn([6, 9], corner), [7.5, 7.5] as Pt].map((p) => p.join(",")).join(" ");
          return <polygon key={corner} points={pts} className={colour ? classesFor(colour).fill : "fill-muted"} />;
        })}
        {/* Tokens. */}
        {tokens.map((tk) => {
          const colour = players[tk.seat]?.color ?? "player-1";
          const label = `${players[tk.seat]?.name}'s token ${tk.token + 1}`;
          const body = (
            <g transform={`translate(${tk.p[0]} ${tk.p[1]})`}>
              {tk.movable && <circle r="0.48" strokeWidth="0.08" className="bp-token-glow fill-none stroke-[var(--lu-glow)]" />}
              <ellipse cy="0.2" rx="0.34" ry="0.14" className="fill-black/25" />
              <path d="M-0.3 0.18Q-0.3 -0.12 0 -0.12Q0.3 -0.12 0.3 0.18Z" strokeWidth="0.05" className={cn(classesFor(colour).fill, "stroke-[var(--lu-ink)]")} />
              <circle cy="-0.22" r="0.2" strokeWidth="0.05" className={cn(classesFor(colour).fill, "stroke-[var(--lu-ink)]")} />
              <circle cx="-0.06" cy="-0.28" r="0.06" className="fill-white/70" />
            </g>
          );
          if (!tk.movable) return <g key={`${tk.seat}-${tk.token}`} aria-label={label}>{body}</g>;
          return (
            <g
              key={`${tk.seat}-${tk.token}`}
              role="button"
              tabIndex={0}
              aria-label={`Move ${label}`}
              className="cursor-pointer outline-none [&:focus-visible_circle:first-child]:stroke-[0.14]"
              onClick={() => onMove({ type: "move", token: tk.token })}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onMove({ type: "move", token: tk.token }))}
            >
              <circle cx={tk.p[0]} cy={tk.p[1]} r="0.55" fill="transparent" />
              {body}
            </g>
          );
        })}
      </svg>

      <div className="flex items-center justify-center gap-4 rounded-3xl border border-border bg-card p-4 shadow-clay">
        <Die value={state.die} rolling={tumbling} className="size-16" />
        <div className="min-w-0 flex-1 sm:flex-none">
          {state.phase === "roll" && canAct ? (
            <Button size="lg" className="w-full sm:w-auto" onClick={() => engine.isValidMove(state, { type: "roll" }, state.players[seat]) && onMove({ type: "roll" })}>
              <Dices aria-hidden="true" />
              Roll Die
            </Button>
          ) : state.phase === "move" && canAct ? (
            <p className="text-sm font-bold">Tap a glowing token to move it {state.die}.</p>
          ) : (
            <p className="text-sm text-muted-foreground">{state.phase === "over" ? "Game over." : `Waiting for ${players[seat]?.name}…`}</p>
          )}
        </div>
      </div>
    </div>
  );
}

function Star({ x, y }: { x: number; y: number }) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 0.14 : 0.32;
    return `${x + Math.cos(a) * r},${y + Math.sin(a) * r}`;
  }).join(" ");
  return <polygon points={pts} className="fill-[var(--lu-star)]" />;
}


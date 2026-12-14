"use client";

import { useRef, useState } from "react";
import { classesFor } from "../colors";
import type { BoardProps } from "../types";
import { dotsAndBoxesEngine as engine, lineAt, type DotsAndBoxesMove, type DotsAndBoxesState } from "./engine";
import { cn } from "@/lib/utils";

/** Centre of a line in grid units (box = 1). */
function centre(state: DotsAndBoxesState, line: number) {
  const { o, r, c } = lineAt(state, line);
  return o === "h" ? { x: c + 0.5, y: r } : { x: c, y: r + 0.5 };
}

const DIRS: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };

export function DotsAndBoxesBoard({ state, onMove, players, interactive = true }: BoardProps<DotsAndBoxesState, DotsAndBoxesMove>) {
  const { rows, cols } = state;
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [focusLine, setFocusLine] = useState(0);
  const result = engine.getResult(state);
  const playing = result.status === "playing";
  const current = players.find((p) => p.id === engine.currentPlayer(state));
  const canMove = interactive && playing && Boolean(current) && !current?.isBot;
  const hover = current ? classesFor(current.color) : null;
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const dir = DIRS[event.key];
    if (!dir) return;
    event.preventDefault();
    const from = centre(state, focusLine);
    let best = -1;
    let bestScore = Infinity;
    for (let i = 0; i < state.lines.length; i++) {
      if (i === focusLine) continue;
      const to = centre(state, i);
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const along = dx * dir[0] + dy * dir[1];
      if (along <= 0) continue;
      const across = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]);
      const score = along + across * 2;
      if (score < bestScore) [best, bestScore] = [i, score];
    }
    if (best >= 0) {
      setFocusLine(best);
      buttons.current[best]?.focus();
    }
  }

  const playerName = (seat: number | null) => (seat === null ? "" : players[seat]?.name ?? "");

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[30rem] rounded-[2rem] border border-border bg-card shadow-clay-lift">
      <div className="absolute inset-[7%]">
        {/* boxes */}
        {state.boxes.map((owner, b) => {
          if (owner === null) return null;
          const r = Math.floor(b / cols);
          const c = b % cols;
          const cls = classesFor(players[owner].color);
          return (
            <div
              key={`box-${b}`}
              className={cn("bp-pop absolute flex items-center justify-center p-[6%]", cls.text)}
              style={{ left: pct(c, cols), top: pct(r, rows), width: pct(1, cols), height: pct(1, rows) }}
              aria-hidden="true"
            >
              <span className={cn("flex size-full items-center justify-center rounded-xl font-heading text-[clamp(0.9rem,4vw,1.6rem)] font-black", cls.soft)}>
                {playerName(owner).charAt(0).toUpperCase()}
              </span>
            </div>
          );
        })}

        {/* lines (buttons) */}
        <div role="group" aria-label="Lines" onKeyDown={onKeyDown}>
          {state.lines.map((seat, i) => {
            const { o, r, c } = lineAt(state, i);
            const drawn = seat !== null;
            const horizontal = o === "h";
            // Tap area: the whole edge, 30% of a box thick, centred on the line.
            const style: React.CSSProperties = horizontal
              ? { left: pct(c, cols), top: pct(r, rows), width: pct(1, cols), height: pct(0.3, rows), transform: "translateY(-50%)" }
              : { left: pct(c, cols), top: pct(r, rows), height: pct(1, rows), width: pct(0.3, cols), transform: "translateX(-50%)" };
            const label = `${horizontal ? "Horizontal" : "Vertical"} line ${horizontal ? `on row ${r + 1}, column ${c + 1}` : `on column ${c + 1}, row ${r + 1}`}: ${drawn ? `drawn by ${playerName(seat)}` : "open"}`;
            return (
              <button
                key={i}
                ref={(el) => {
                  buttons.current[i] = el;
                }}
                type="button"
                tabIndex={i === focusLine ? 0 : -1}
                aria-label={label}
                aria-disabled={drawn || !canMove || undefined}
                disabled={drawn || !playing}
                onFocus={() => setFocusLine(i)}
                onClick={() => canMove && onMove(i)}
                className={cn(
                  "group/line absolute z-10 flex items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/60 disabled:cursor-default",
                  canMove && !drawn && "cursor-pointer",
                )}
                style={style}
              >
                <span
                  className={cn(
                    "pointer-events-none rounded-full transition-[background-color,opacity] duration-150",
                    horizontal ? "h-[22%] min-h-1.5 w-[88%]" : "h-[88%] w-[22%] min-w-1.5",
                    drawn ? classesFor(players[seat].color).bg : "bg-foreground/10",
                    !drawn && canMove && hover?.lineHover,
                    i === state.lastLine && "bp-line-flash",
                  )}
                />
              </button>
            );
          })}
        </div>

        {/* dots */}
        {Array.from({ length: (rows + 1) * (cols + 1) }, (_, k) => {
          const r = Math.floor(k / (cols + 1));
          const c = k % (cols + 1);
          return (
            <span
              key={`dot-${k}`}
              aria-hidden="true"
              className="pointer-events-none absolute z-20 size-[3.2%] min-h-2.5 min-w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground"
              style={{ left: pct(c, cols), top: pct(r, rows) }}
            />
          );
        })}
      </div>
    </div>
  );
}

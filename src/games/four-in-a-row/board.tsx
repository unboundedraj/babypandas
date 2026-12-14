"use client";

import { useRef, useState } from "react";
import { classesFor } from "../colors";
import type { BoardProps } from "../types";
import { COLS, ROWS, dropRow, fourInARowEngine as engine, winningCells, type FourInARowMove, type FourInARowState } from "./engine";
import { cn } from "@/lib/utils";

/** SVG units: 100 per cell, 30 of frame around the edge. */
const CELL = 100;
const PAD = 30;
const W = COLS * CELL + PAD * 2;
const H = ROWS * CELL + PAD * 2;
const HOLE = 40;
const cx = (col: number) => PAD + CELL / 2 + col * CELL;
const cy = (row: number) => PAD + CELL / 2 + row * CELL;

/** The frame: a rounded slab with 42 round holes cut out (even-odd fill). */
const FRAME_PATH = (() => {
  const r = 46;
  let d = `M${r} 0H${W - r}A${r} ${r} 0 0 1 ${W} ${r}V${H - r}A${r} ${r} 0 0 1 ${W - r} ${H}H${r}A${r} ${r} 0 0 1 0 ${H - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;
  for (let row = 0; row < ROWS; row++)
    for (let col = 0; col < COLS; col++) {
      const x = cx(col);
      const y = cy(row);
      d += `M${x - HOLE} ${y}a${HOLE} ${HOLE} 0 1 0 ${HOLE * 2} 0a${HOLE} ${HOLE} 0 1 0 ${-HOLE * 2} 0Z`;
    }
  return d;
})();

export function FourInARowBoard({ state, onMove, players, interactive = true }: BoardProps<FourInARowState, FourInARowMove>) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [aim, setAim] = useState<number | null>(null);
  const result = engine.getResult(state);
  const playing = result.status === "playing";
  const current = players.find((p) => p.id === engine.currentPlayer(state));
  const canMove = interactive && playing && Boolean(current) && !current?.isBot;
  const win = result.status === "win" ? winningCells(state.board) : null;
  const winSet = new Set(win?.cells ?? []);

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const index = buttons.current.findIndex((b) => b === document.activeElement);
    if (index < 0) return;
    const target =
      event.key === "ArrowRight" ? (index + 1) % COLS
      : event.key === "ArrowLeft" ? (index + COLS - 1) % COLS
      : event.key === "Home" ? 0
      : event.key === "End" ? COLS - 1
      : -1;
    if (target < 0) return;
    event.preventDefault();
    buttons.current[target]?.focus();
  }

  const previewCol = canMove && aim !== null && dropRow(state.board, aim) >= 0 ? aim : null;

  return (
    <div className="mx-auto w-full max-w-[32rem]" onPointerLeave={() => setAim(null)}>
      {/* the disc about to drop, above the aimed column */}
      <div className="relative mb-1 [@media(pointer:coarse)]:hidden" style={{ aspectRatio: `${W} / ${CELL}` }} aria-hidden="true">
        {previewCol !== null && current && (
          <span
            className={cn("absolute top-[8%] aspect-square rounded-full opacity-80 shadow-clay transition-[left] duration-100", classesFor(current.color).bg)}
            style={{ left: `${((cx(previewCol) - HOLE) / W) * 100}%`, width: `${((HOLE * 2) / W) * 100}%` }}
          />
        )}
      </div>

      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full drop-shadow-[0_14px_22px_rgb(0_0_0/0.18)]" role="img" aria-label={`Four-in-a-Row board, ${state.moves} discs played`}>
          <rect x={PAD / 2} y={PAD / 2} width={W - PAD} height={H - PAD} rx={30} className="fill-muted" />
          {/* discs sit behind the frame, so a dropping disc is seen through the holes */}
          <g>
            {state.board.map((seat, i) => {
              if (seat === null) return null;
              const row = Math.floor(i / COLS);
              const col = i % COLS;
              const player = players[seat];
              const dim = win && !winSet.has(i);
              const style = i === state.lastCell ? ({ "--drop": (row + 1) * CELL + PAD, "--rows": row + 1 } as React.CSSProperties) : undefined;
              return (
                <g key={`${i}-${seat}`} className={cn(i === state.lastCell && "bp-drop")} style={style} opacity={dim ? 0.35 : 1}>
                  <circle cx={cx(col)} cy={cy(row)} r={HOLE + 3} className={classesFor(player.color).fill} />
                  <circle cx={cx(col)} cy={cy(row)} r={HOLE - 12} fill="none" stroke="#fff" strokeOpacity={0.28} strokeWidth={5} />
                </g>
              );
            })}
          </g>
          <path d={FRAME_PATH} fillRule="evenodd" className="fill-foreground" />
          {win &&
            win.cells.map((i) => (
              <circle key={`w${i}`} cx={cx(i % COLS)} cy={cy(Math.floor(i / COLS))} r={HOLE + 2} fill="none" strokeWidth={7} className="bp-win-ring stroke-highlight" />
            ))}
        </svg>

        {/* one button per column, over the board */}
        <div
          role="group"
          aria-label="Columns"
          onKeyDown={onKeyDown}
          className="absolute grid grid-cols-7"
          style={{ inset: `${(PAD / H) * 100}% ${(PAD / W) * 100}%` }}
        >
          {Array.from({ length: COLS }, (_, col) => {
            const free = dropRow(state.board, col) + 1;
            const disabled = !playing || free === 0;
            return (
              <button
                key={col}
                ref={(el) => {
                  buttons.current[col] = el;
                }}
                type="button"
                aria-label={`Column ${col + 1}: ${free === 0 ? "full" : `${free} free ${free === 1 ? "space" : "spaces"}`}`}
                aria-disabled={disabled || !canMove || undefined}
                disabled={disabled}
                onClick={() => canMove && onMove(col)}
                onPointerEnter={() => setAim(col)}
                onFocus={() => setAim(col)}
                className={cn(
                  "rounded-[1.4rem] outline-none transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/70 disabled:cursor-default",
                  canMove && free > 0 && "cursor-pointer hover:bg-background/10",
                )}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

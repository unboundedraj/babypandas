"use client";

import { useRef } from "react";
import { classesFor } from "../colors";
import type { BoardProps } from "../types";
import { markOf, ticTacToeEngine as engine, winningLine, type Seat, type TicTacToeMove, type TicTacToeState } from "./engine";
import { cn } from "@/lib/utils";

/** Cell centres in a 0–100 box: 3 cells with 4% gaps. */
const CENTRE = [15.333, 50, 84.667];

function Mark({ mark, className, ghost = false }: { mark: "X" | "O"; className: string; ghost?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className={cn("pointer-events-none absolute inset-[18%] overflow-visible", ghost ? "opacity-0 transition-opacity duration-150 group-hover/cell:opacity-25" : "bp-pop")} aria-hidden="true">
      {mark === "X" ? (
        <path d="M14 14 86 86M86 14 14 86" className={className} strokeWidth={17} strokeLinecap="round" fill="none" />
      ) : (
        <circle cx="50" cy="50" r="37" className={className} strokeWidth={15} fill="none" />
      )}
    </svg>
  );
}

export function TicTacToeBoard({ state, onMove, players, interactive = true }: BoardProps<TicTacToeState, TicTacToeMove>) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const result = engine.getResult(state);
  const win = winningLine(state.board);
  const current = players.find((p) => p.id === engine.currentPlayer(state));
  const canMove = interactive && result.status === "playing" && Boolean(current) && !current?.isBot;
  const turnSeat = state.turn;

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const index = buttons.current.findIndex((b) => b === document.activeElement);
    if (index < 0) return;
    const row = Math.floor(index / 3);
    const col = index % 3;
    const target =
      event.key === "ArrowRight" ? row * 3 + ((col + 1) % 3)
      : event.key === "ArrowLeft" ? row * 3 + ((col + 2) % 3)
      : event.key === "ArrowDown" ? ((row + 1) % 3) * 3 + col
      : event.key === "ArrowUp" ? ((row + 2) % 3) * 3 + col
      : -1;
    if (target < 0) return;
    event.preventDefault();
    buttons.current[target]?.focus();
  }

  const lineEnds = win
    ? (() => {
        const [a, , c] = win.line;
        const x1 = CENTRE[a % 3], y1 = CENTRE[Math.floor(a / 3)], x2 = CENTRE[c % 3], y2 = CENTRE[Math.floor(c / 3)];
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), ext = 9;
        return { x1: x1 - (dx / len) * ext, y1: y1 - (dy / len) * ext, x2: x2 + (dx / len) * ext, y2: y2 + (dy / len) * ext };
      })()
    : null;

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[26rem]">
      <div role="grid" aria-label="Tic-Tac-Toe board" onKeyDown={onKeyDown} className="grid size-full grid-cols-3 grid-rows-3 gap-[4%]">
        {state.board.map((cell, i) => {
          const owner = cell === null ? null : players[cell];
          const mark = cell === null ? null : markOf(state, cell as Seat);
          const inWin = win?.line.includes(i) ?? false;
          const disabled = cell !== null || result.status !== "playing";
          const label = `Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}: ${mark ?? "empty"}`;
          return (
            <div role="gridcell" key={i} className="contents">
              <button
                ref={(el) => {
                  buttons.current[i] = el;
                }}
                type="button"
                aria-label={label}
                aria-disabled={disabled || !canMove || undefined}
                disabled={disabled}
                onClick={() => canMove && onMove(i)}
                className={cn(
                  "group/cell relative rounded-[22%] bg-muted shadow-[inset_0_-3px_0_oklch(0_0_0/0.06)] transition-[background-color,transform,box-shadow] duration-150 outline-none focus-visible:ring-3 focus-visible:ring-ring/60 disabled:cursor-default dark:shadow-[inset_0_-3px_0_oklch(0_0_0/0.25)]",
                  canMove && cell === null && "cursor-pointer hover:bg-accent active:scale-[0.97]",
                  inWin && "bg-highlight-soft",
                )}
              >
                {owner && mark && <Mark key={`${i}-${mark}`} mark={mark} className={classesFor(owner.color).stroke} />}
                {!owner && canMove && <Mark ghost mark={markOf(state, turnSeat)} className={classesFor(players[turnSeat].color).stroke} />}
              </button>
            </div>
          );
        })}
      </div>
      {lineEnds && (
        <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
          <line {...lineEnds} pathLength={1} className="bp-draw stroke-foreground" strokeWidth={2.6} strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}

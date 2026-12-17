"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { cn } from "@/lib/utils";
import { classesFor } from "../colors";
import type { BoardProps } from "../types";
import {
  SIZE,
  at,
  checkersEngine as engine,
  colOf,
  isDark,
  legalMoves,
  rowOf,
  toGrid,
  type CheckersMove,
  type CheckersState,
  type GenMove,
} from "./engine";

/** SVG units per square. */
const SQ = 100;
const HOP_MS = 170;

const CROWN = "M-22 8 L-26 -14 L-12 -2 L0 -20 L12 -2 L26 -14 L22 8 Z";

export function CheckersBoard({
  state,
  onMove,
  players,
  me,
  interactive = true,
}: BoardProps<CheckersState, CheckersMove>) {
  const reduced = usePrefersReducedMotion();
  const result = engine.getResult(state);
  const playing = result.status === "playing";
  const current = players.find((p) => p.id === engine.currentPlayer(state));
  const canMove = interactive && playing && Boolean(current) && !current?.isBot;
  // Online, the player in seat 1 sees the board turned round (own pieces at the bottom).
  const flip = me !== undefined && me === state.players[1];
  const view = (i: number) => (flip ? SIZE * SIZE - 1 - i : i);
  const xOf = (i: number) => colOf(view(i)) * SQ;
  const yOf = (i: number) => rowOf(view(i)) * SQ;
  const colorOf = (seat: 0 | 1) =>
    classesFor(
      players.find((p) => p.id === state.players[seat])?.color ??
        (seat === 0 ? "player-1" : "player-2"),
    );
  const nameOf = (seat: 0 | 1) =>
    players.find((p) => p.id === state.players[seat])?.name ??
    `Player ${seat + 1}`;

  const moves = useMemo<GenMove[]>(
    () => (canMove ? legalMoves(toGrid(state.board), state.turn) : []),
    [canMove, state.board, state.turn],
  );
  const movable = useMemo(() => new Set(moves.map((m) => m.path[0])), [moves]);
  const [picked, setPicked] = useState<{ from: number; turn: number } | null>(
    null,
  );
  const selected =
    picked && picked.turn === state.moves && movable.has(picked.from)
      ? picked.from
      : null;
  const targets =
    selected === null ? [] : moves.filter((m) => m.path[0] === selected);
  const [focus, setFocus] = useState<number>(() => at(SIZE - 3, 0));
  const buttons = useRef<Map<number, HTMLButtonElement>>(new Map());

  // Slide the last moved piece along its path, hop by hop.
  const pieceEls = useRef<Map<number, SVGGElement>>(new Map());
  const lastKey = state.moves;
  useLayoutEffect(() => {
    const last = state.last;
    if (!last || reduced) return;
    const to = last.path[last.path.length - 1];
    const piece = state.board[to];
    const el = piece ? pieceEls.current.get(piece.id) : undefined;
    if (!el?.animate) return;
    const frames = last.path.map((sq) => ({
      transform: `translate(${xOf(sq) + SQ / 2}px, ${yOf(sq) + SQ / 2}px)`,
    }));
    el.animate(frames, {
      duration: HOP_MS * (last.path.length - 1),
      easing: "ease-in-out",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastKey]);

  function press(sq: number) {
    if (!canMove) return;
    if (movable.has(sq)) {
      setPicked(selected === sq ? null : { from: sq, turn: state.moves });
      return;
    }
    const move = targets.find((m) => m.path[m.path.length - 1] === sq);
    if (move) {
      setPicked(null);
      onMove({ path: move.path });
    }
  }

  function onKey(e: React.KeyboardEvent, sq: number) {
    const v = view(sq);
    let r = rowOf(v);
    let c = colOf(v);
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      r += e.key === "ArrowUp" ? -1 : 1;
      c += c + 1 < SIZE && (r + c + 1) % 2 === 1 ? 1 : -1;
    } else if (e.key === "ArrowLeft") c -= 2;
    else if (e.key === "ArrowRight") c += 2;
    else return;
    e.preventDefault();
    if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return;
    const next = view(at(r, c));
    setFocus(next);
    buttons.current.get(next)?.focus();
  }

  const last = state.last;
  const lastSquares = new Set(
    last ? [last.path[0], last.path[last.path.length - 1]] : [],
  );
  const pathDots = new Set(targets.flatMap((m) => m.path.slice(1, -1)));
  const ends = new Set(targets.map((m) => m.path[m.path.length - 1]));

  return (
    <div className="mx-auto w-full max-w-[min(100%,calc(100svh-24rem))] min-w-[260px]">
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl border-[6px] border-[var(--ck-frame)] shadow-clay">
        <svg
          viewBox={`0 0 ${SIZE * SQ} ${SIZE * SQ}`}
          className="absolute inset-0 size-full"
          aria-hidden="true"
        >
          {Array.from({ length: SIZE * SIZE }, (_, i) => (
            <rect
              key={i}
              x={xOf(i)}
              y={yOf(i)}
              width={SQ}
              height={SQ}
              className={
                isDark(i) ? "fill-[var(--ck-dark)]" : "fill-[var(--ck-light)]"
              }
            />
          ))}
          {[...lastSquares].map((sq) => (
            <rect
              key={`last-${sq}`}
              x={xOf(sq)}
              y={yOf(sq)}
              width={SQ}
              height={SQ}
              className="fill-[var(--ck-last)]"
            />
          ))}
          {selected !== null && (
            <rect
              x={xOf(selected)}
              y={yOf(selected)}
              width={SQ}
              height={SQ}
              className="fill-[var(--ck-pick)]"
            />
          )}
          {/* Pieces just captured fade away. */}
          {last &&
            !reduced &&
            last.captured.map((sq) => (
              <circle
                key={`gone-${state.moves}-${sq}`}
                cx={xOf(sq) + SQ / 2}
                cy={yOf(sq) + SQ / 2}
                r={38}
                className={cn(
                  "bp-ck-gone",
                  colorOf(last.by === 0 ? 1 : 0).fill,
                )}
              />
            ))}
          {state.board.map((p, sq) =>
            p ? (
              <g
                key={p.id}
                ref={(el) => {
                  if (el) pieceEls.current.set(p.id, el);
                  else pieceEls.current.delete(p.id);
                }}
                style={{
                  transform: `translate(${xOf(sq) + SQ / 2}px, ${yOf(sq) + SQ / 2}px)`,
                }}
              >
                <circle r={40} cy={5} className="fill-black/25" />
                <circle r={39} className={colorOf(p.seat).fill} />
                <circle
                  r={29}
                  strokeWidth={4}
                  className="fill-none stroke-white/35"
                />
                <circle
                  r={39}
                  strokeWidth={2.5}
                  className="fill-none stroke-black/20"
                />
                {p.king && <path d={CROWN} className="fill-white" />}
                {canMove && movable.has(sq) && selected === null && (
                  <circle
                    r={45}
                    strokeWidth={4}
                    className="bp-ck-ready fill-none stroke-[var(--ck-hint)]"
                  />
                )}
              </g>
            ) : null,
          )}
          {[...pathDots].map((sq) => (
            <circle
              key={`via-${sq}`}
              cx={xOf(sq) + SQ / 2}
              cy={yOf(sq) + SQ / 2}
              r={9}
              className="fill-[var(--ck-hint)] opacity-60"
            />
          ))}
          {[...ends].map((sq) => (
            <circle
              key={`to-${sq}`}
              cx={xOf(sq) + SQ / 2}
              cy={yOf(sq) + SQ / 2}
              r={17}
              className="fill-[var(--ck-hint)]"
            />
          ))}
        </svg>
        <div className="absolute inset-0 grid grid-cols-8 grid-rows-8">
          {Array.from({ length: SIZE * SIZE }, (_, k) => {
            const sq = view(k);
            if (!isDark(sq)) return <div key={k} aria-hidden="true" />;
            const p = state.board[sq];
            const label = `Row ${rowOf(sq) + 1}, column ${colOf(sq) + 1}: ${p ? `${nameOf(p.seat)}'s ${p.king ? "king" : "piece"}` : "empty"}${ends.has(sq) ? ", move here" : ""}${selected === sq ? ", selected" : ""}`;
            const active = canMove && (movable.has(sq) || ends.has(sq));
            return (
              <button
                key={k}
                ref={(el) => {
                  if (el) buttons.current.set(sq, el);
                  else buttons.current.delete(sq);
                }}
                type="button"
                tabIndex={focus === sq ? 0 : -1}
                aria-label={label}
                aria-pressed={selected === sq ? true : undefined}
                aria-disabled={!active}
                onFocus={() => setFocus(sq)}
                onClick={() => press(sq)}
                onKeyDown={(e) => onKey(e, sq)}
                className={cn(
                  "outline-none focus-visible:ring-4 focus-visible:ring-ring focus-visible:ring-inset",
                  active ? "cursor-pointer" : "cursor-default",
                )}
              />
            );
          })}
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {selected !== null
          ? `Piece selected. ${ends.size} ${ends.size === 1 ? "place" : "places"} to move.`
          : ""}
      </p>
    </div>
  );
}

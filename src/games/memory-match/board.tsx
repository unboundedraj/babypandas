"use client";

import { useRef } from "react";
import { classesFor } from "../colors";
import type { BoardProps } from "../types";
import { CardBack, CardDefs, FACES } from "./art";
import { COLUMNS, HIDDEN, isUp, memoryEngine as engine, type MemoryMove, type MemoryState } from "./engine";
import { cn } from "@/lib/utils";

/** Widest the grid gets, by size, so cards stay a comfortable size. */
const MAX_WIDTH = { small: "max-w-[26rem]", classic: "max-w-[36rem]", large: "max-w-[34rem]" } as const;

export function MemoryBoard({ state, onMove, players, interactive = true }: BoardProps<MemoryState, MemoryMove>) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const result = engine.getResult(state);
  const current = players.find((p) => p.id === engine.currentPlayer(state));
  const canMove = interactive && result.status === "playing" && Boolean(current) && !current?.isBot;
  const cols = COLUMNS[state.size];

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const index = buttons.current.findIndex((b) => b === document.activeElement);
    if (index < 0) return;
    const n = state.cards.length;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[event.key];
    const target = step === undefined ? (event.key === "Home" ? 0 : event.key === "End" ? n - 1 : -1) : (index + step + n) % n;
    if (target < 0) return;
    event.preventDefault();
    buttons.current[target]?.focus();
  }

  return (
    <div className={cn("mx-auto w-full", MAX_WIDTH[state.size])}>
      <CardDefs />
      <div
        role="grid"
        aria-label="Memory cards"
        onKeyDown={onKeyDown}
        className="grid gap-[clamp(0.3rem,1.6vw,0.75rem)]"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {state.cards.map((card, i) => {
          const up = isUp(state, i);
          const matched = card.by !== null;
          const face = card.face === HIDDEN ? null : FACES[card.face];
          const owner = matched ? players[card.by!] : null;
          const name = face?.name ?? "";
          const label = !up
            ? `Card ${i + 1}, face down`
            : matched
              ? `Card ${i + 1}, ${name}, pair found${owner && players.length > 1 ? ` by ${owner.name}` : ""}`
              : `Card ${i + 1}, ${name}`;
          const pickable = canMove && !matched && !state.flipped.includes(i);
          return (
            <div role="gridcell" key={i} className="contents">
              <button
                ref={(el) => {
                  buttons.current[i] = el;
                }}
                type="button"
                aria-label={label}
                aria-disabled={!pickable || undefined}
                onClick={() => pickable && onMove({ card: i })}
                data-up={up || undefined}
                data-matched={matched || undefined}
                className={cn(
                  "bp-mm-card group/card relative aspect-[3/4] w-full rounded-[10%/7.5%] outline-none focus-visible:ring-3 focus-visible:ring-ring/60",
                  pickable && !up && "cursor-pointer",
                  !pickable && "cursor-default",
                )}
              >
                <span
                  className={cn(
                    "bp-mm-inner rounded-[inherit] transition-[translate]",
                    pickable && !up && "group-hover/card:-translate-y-0.5",
                  )}
                >
                  {/* Back: deep jade linen with gold. */}
                  <span className="bp-mm-face bp-mm-grain bg-[var(--mm-back)] shadow-clay">
                    <CardBack />
                  </span>
                  {/* Front: ivory paper with a fine gold frame. */}
                  <span
                    className={cn(
                      "bp-mm-face bp-mm-front bp-mm-grain flex items-center justify-center bg-[var(--mm-paper)] shadow-clay",
                      matched && "shadow-clay-lift",
                    )}
                  >
                    <span className="absolute inset-[5%] rounded-[8%/6%] border border-[var(--mm-gold)]/60" aria-hidden="true" />
                    {face && (
                      <svg viewBox="0 0 100 100" className="relative w-[82%]" aria-hidden="true">
                        <face.Art />
                      </svg>
                    )}
                    {owner && players.length > 1 && (
                      <span
                        className={cn("absolute right-[9%] bottom-[7%] size-[11%] rounded-full ring-2 ring-[var(--mm-paper)]", classesFor(owner.color).bg)}
                        aria-hidden="true"
                      />
                    )}
                  </span>
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

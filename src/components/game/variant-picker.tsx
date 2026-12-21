"use client";

import type { GameVariant } from "@/games/types";

/** Choose between a game's ways to play (`meta.variants`): on the setup page, and by the host in a room's lobby. */
export function VariantPicker({ variants, value, onChange }: { variants: GameVariant[]; value: string; onChange(id: string): void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold">Game type</legend>
      <div role="radiogroup" aria-label="Game type" className="grid gap-2 sm:grid-cols-2">
        {variants.map((v) => (
          <button
            key={v.id}
            type="button"
            role="radio"
            aria-checked={value === v.id}
            onClick={() => onChange(v.id)}
            className="flex flex-col gap-1 rounded-3xl border border-border bg-background/60 p-4 text-left transition-[border-color,background-color,box-shadow] duration-150 outline-none hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:border-primary aria-checked:bg-card aria-checked:shadow-clay"
          >
            <span className="font-heading font-extrabold">{v.name}</span>
            <span className="text-sm text-muted-foreground">{v.description}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

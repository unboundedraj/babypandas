import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { GameCard } from "@/components/game/game-card";
import { QuickTools } from "@/components/game/quick-tools";
import { buttonVariants } from "@/components/ui/button";
import {
  CATEGORIES,
  MODE_FILTERS,
  PLAYER_COUNT_FILTERS,
  catalogEntries,
  filterCatalog,
  parseFilters,
  type CatalogFilters,
} from "@/games/catalog";
import { categoryLabels, modeLabels } from "@/games/labels";
import { byPlays } from "@/lib/plays";
import { playCounts } from "@/lib/plays-server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "All games",
  description: "Every babypandas game. Filter by number of players, way to play and type of game.",
};

type FilterKey = keyof CatalogFilters;

function hrefWith(filters: CatalogFilters, key: FilterKey, value: string | undefined) {
  const next = new URLSearchParams();
  const merged = { ...filters, [key]: value };
  for (const k of ["players", "mode", "category"] as const) {
    if (merged[k]) next.set(k, merged[k]!);
  }
  const query = next.toString();
  return query ? `/games?${query}` : "/games";
}

function FilterGroup({
  label,
  name,
  options,
  filters,
}: {
  label: string;
  name: FilterKey;
  options: { value: string; label: string }[];
  filters: CatalogFilters;
}) {
  const current = filters[name];
  const chip =
    "inline-flex h-11 items-center rounded-full border px-4 text-sm font-bold transition-[color,background-color,border-color] duration-150 outline-none focus-visible:ring-3 focus-visible:ring-ring/50";
  const items = [{ value: undefined as string | undefined, label: "Any" }, ...options];
  return (
    <div role="group" aria-labelledby={`filter-${name}`} className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
      <p id={`filter-${name}`} className="text-sm font-bold text-muted-foreground md:w-28 md:shrink-0">
        {label}
      </p>
      <ul className="flex flex-wrap gap-2">
        {items.map((o) => {
          const active = current === o.value;
          return (
            <li key={o.label}>
              <Link
                href={hrefWith(filters, name, o.value)}
                scroll={false}
                aria-current={active ? "true" : undefined}
                className={cn(
                  chip,
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-puffy"
                    : "border-border bg-card text-foreground hover:border-foreground/25 hover:bg-muted",
                )}
              >
                {o.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

async function Catalog({ searchParams }: { searchParams: PageProps<"/games">["searchParams"] }) {
  const params = await searchParams;
  const filters = parseFilters({ get: (n) => (typeof params[n] === "string" ? (params[n] as string) : null) });
  const entries = catalogEntries();
  // Most played first.
  const counts = await playCounts();
  const results = byPlays(filterCatalog(entries, filters), counts);
  const categories = CATEGORIES.filter((c) => entries.some((e) => e.meta.category === c));
  const filtered = Boolean(filters.players || filters.mode || filters.category);

  return (
    <div className="space-y-10">
      <div className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5 shadow-clay sm:p-6">
        <FilterGroup
          label="Players"
          name="players"
          filters={filters}
          options={PLAYER_COUNT_FILTERS.map((p) => ({ value: p, label: p }))}
        />
        <FilterGroup
          label="Way to play"
          name="mode"
          filters={filters}
          options={MODE_FILTERS.map((m) => ({ value: m, label: modeLabels[m] }))}
        />
        <FilterGroup
          label="Type of game"
          name="category"
          filters={filters}
          options={categories.map((c) => ({ value: c, label: categoryLabels[c] }))}
        />
      </div>

      <p className="text-sm font-bold text-muted-foreground tabular-nums" aria-live="polite">
        {results.length === 1 ? "1 game" : `${results.length} games`}
        {filtered && " match these filters"}
      </p>

      {results.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
          {results.map((entry) => (
            <li key={entry.meta.slug}>
              <GameCard entry={entry} headingLevel={2} plays={counts[entry.meta.slug] ?? 0} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-4 rounded-3xl border border-dashed border-border px-6 py-16 text-center">
          <p className="font-heading text-xl font-extrabold">No games match these filters yet</p>
          <p className="max-w-md text-muted-foreground">
            Online rooms and more games are on the way. Clear the filters to see every game.
          </p>
          <Link href="/games" scroll={false} className={buttonVariants({ variant: "outline", className: "h-11" })}>
            Clear Filters
          </Link>
        </div>
      )}
    </div>
  );
}

function CatalogFallback() {
  return (
    <div className="space-y-10" aria-busy="true">
      <div className="h-48 rounded-3xl bg-muted/50 lg:h-32" />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="h-80 rounded-3xl bg-muted/50" />
        ))}
      </ul>
    </div>
  );
}

export default function GamesPage({ searchParams }: PageProps<"/games">) {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-12 sm:px-6 sm:py-16">
      <div className="max-w-2xl space-y-3">
        <h1 className="font-heading text-4xl font-black tracking-tight sm:text-5xl">All games</h1>
        <p className="text-lg text-muted-foreground">
          Most played first. Filter by how many are playing and how you want to play. Each game is free and needs no account.
        </p>
      </div>
      <QuickTools />
      <Suspense fallback={<CatalogFallback />}>
        <Catalog searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Clock, Users } from "lucide-react";
import { ModeIcon } from "@/components/game/mode-icon";
import { SetupForm } from "@/components/game/setup-form";
import { buttonVariants } from "@/components/ui/button";
import { catalogEntries } from "@/games/catalog";
import { durationLabel, modeLabels, playerCountLabel } from "@/games/labels";
import { getGame } from "@/games/registry";
import { isCustomGame } from "@/games/types";
import { cn } from "@/lib/utils";

export function generateStaticParams() {
  return catalogEntries().map((e) => ({ slug: e.meta.slug }));
}

export async function generateMetadata({ params }: PageProps<"/games/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const entry = catalogEntries().find((e) => e.meta.slug === slug);
  if (!entry) return {};
  return { title: entry.meta.name, description: `${entry.meta.tagline} ${entry.meta.description}` };
}

function GamePageFallback() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14" aria-busy="true">
      <div className="mb-6 h-11 w-32 rounded-full bg-muted/60" />
      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:gap-x-10">
        <div className="space-y-6">
          <div className="h-28 rounded-3xl bg-muted/60" />
          <div className="h-64 rounded-3xl bg-muted/60" />
        </div>
        <div className="h-[30rem] rounded-[2rem] bg-muted/60" />
      </div>
    </div>
  );
}

export default function GamePage({ params }: PageProps<"/games/[slug]">) {
  // The params read sits inside Suspense so navigation to this page stays instant.
  return (
    <Suspense fallback={<GamePageFallback />}>
      <GameDetails params={params} />
    </Suspense>
  );
}

async function GameDetails({ params }: { params: PageProps<"/games/[slug]">["params"] }) {
  const { slug } = await params;
  const entry = catalogEntries().find((e) => e.meta.slug === slug);
  if (!entry) notFound();
  const { meta, Thumbnail } = entry;
  const game = getGame(slug);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <Link href="/games" className="mb-6 inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
        <ArrowLeft className="size-4" aria-hidden="true" />
        All games
      </Link>

      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:grid-rows-[auto_1fr] lg:gap-x-10">
        <div className="order-1 space-y-6 lg:order-none">
          <div className="flex items-center gap-5">
            {Thumbnail && (
              <div className="flex size-24 shrink-0 items-center justify-center rounded-3xl border border-border bg-secondary/60 shadow-clay sm:size-28 dark:bg-secondary/40">
                <Thumbnail className="h-16 w-auto sm:h-20" />
              </div>
            )}
            <div className="min-w-0 space-y-1">
              <h1 className="font-heading text-4xl font-black tracking-tight sm:text-5xl">{meta.name}</h1>
              <p className="text-lg text-muted-foreground">{meta.tagline}</p>
            </div>
          </div>
          <ul className="flex flex-wrap gap-2 text-sm font-bold text-secondary-foreground" aria-label="Game details">
            <li className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5">
              <Users className="size-4" aria-hidden="true" />
              {playerCountLabel(meta)}
            </li>
            <li className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 tabular-nums">
              <Clock className="size-4" aria-hidden="true" />
              {durationLabel(meta.avgDurationMin)}
            </li>
            {meta.modes.map((m) => (
              <li key={m} className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5">
                <ModeIcon mode={m} className="size-4" />
                {modeLabels[m]}
              </li>
            ))}
          </ul>
        </div>

        <section aria-labelledby="rules" className="order-3 self-start rounded-3xl border border-border bg-card p-6 shadow-clay lg:order-none lg:col-start-1">
            <h2 id="rules" className="mb-4 font-heading text-xl font-extrabold">
              How to play
            </h2>
            {game ? (
              <ol className="space-y-3">
                {game.rules.map((rule, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/12 text-sm font-black text-primary tabular-nums">
                      {i + 1}
                    </span>
                    <span className="pt-0.5 text-muted-foreground">{rule}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-muted-foreground">{meta.description}</p>
            )}
        </section>

        <section
          aria-labelledby="setup"
          className="order-2 rounded-[2rem] border border-border bg-card p-5 shadow-clay-lift sm:p-7 lg:order-none lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start"
        >
          {game ? (
            <>
              <h2 id="setup" className="mb-6 font-heading text-2xl font-black">
                Set up a game
              </h2>
              {isCustomGame(game) ? <game.Setup meta={meta} /> : <SetupForm meta={meta} />}
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-4 py-10 text-center">
              <span className="rounded-full bg-highlight-soft px-3 py-1 text-sm font-bold text-highlight-soft-foreground">Coming soon</span>
              <h2 id="setup" className="font-heading text-2xl font-black">
                {meta.name} is on the way
              </h2>
              <p className="max-w-sm text-muted-foreground">New games are added one at a time. Try one that is ready now.</p>
              <Link href="/games" className={cn(buttonVariants({ size: "lg" }))}>
                See All Games
              </Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

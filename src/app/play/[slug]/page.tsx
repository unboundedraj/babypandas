import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PlayScreen } from "@/components/game/play-screen";
import { games, getGame } from "@/games/registry";

export function generateStaticParams() {
  return games.map((g) => ({ slug: g.meta.slug }));
}

export async function generateMetadata({ params }: PageProps<"/play/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const game = getGame(slug);
  return game ? { title: `Play ${game.meta.name}`, robots: { index: false } } : {};
}

function PlayFallback() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6" aria-busy="true">
      <div className="mb-6 h-24 rounded-3xl bg-muted/60" />
      <div className="mx-auto aspect-square w-full max-w-[26rem] rounded-3xl bg-muted/60" />
    </div>
  );
}

async function PlayGame({ params }: { params: PageProps<"/play/[slug]">["params"] }) {
  const { slug } = await params;
  if (!getGame(slug)) notFound();
  return <PlayScreen slug={slug} />;
}

export default function PlayPage({ params }: PageProps<"/play/[slug]">) {
  // The params read (and the search params PlayScreen reads) sit inside Suspense.
  return (
    <Suspense fallback={<PlayFallback />}>
      <PlayGame params={params} />
    </Suspense>
  );
}

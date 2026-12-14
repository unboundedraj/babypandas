import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { GameCard } from "@/components/game/game-card";
import { buttonVariants } from "@/components/ui/button";
import { featuredEntries } from "@/games/catalog";
import { cn } from "@/lib/utils";
import { Section } from "./section";

export function FeaturedGames() {
  const entries = featuredEntries();
  return (
    <Section
      id="featured"
      title="Featured games"
      lead="Quick classics for two, and board games for up to four. New games are added one at a time, starting with Tic-Tac-Toe."
      action={
        <Link href="/games" className={cn(buttonVariants({ variant: "outline" }), "group/arrow h-11 self-start sm:self-auto")}>
          See all games
          <ArrowRight className="transition-transform duration-150 group-hover/arrow:translate-x-[3px]" aria-hidden="true" />
        </Link>
      }
    >
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
        {entries.map((entry, i) => (
          <li key={entry.meta.slug} className={cn(i === 0 && "sm:col-span-2")}>
            <GameCard entry={entry} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

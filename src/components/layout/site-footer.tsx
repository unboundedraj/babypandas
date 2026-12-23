import Link from "next/link";
import { ArrowRight, ArrowUp, Heart } from "lucide-react";
import { PandaHead } from "@/components/brand/panda";
import { buttonVariants } from "@/components/ui/button";
import { catalogEntries } from "@/games/catalog";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";
import { VisitorCounter } from "./visitor-counter";

/** GitHub's mark, used only to link to a GitHub profile. */
function GitHubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

async function CopyrightYear() {
  "use cache";
  return <>{new Date().getFullYear()}</>;
}

const linkClass =
  "inline-flex min-h-11 items-center gap-2 rounded-md text-[0.95rem] font-semibold text-foreground/80 transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 sm:min-h-9";

function CallToAction() {
  return (
    <div className="relative overflow-hidden rounded-[2rem] bg-foreground px-6 py-10 text-background shadow-clay-lift sm:px-12 sm:py-14">
      <div className="relative z-10 max-w-lg space-y-4">
        <h2 className="font-heading text-3xl leading-tight font-black tracking-tight sm:text-4xl">
          Pick a game and play in under a minute
        </h2>
        <p className="text-background/70 sm:text-lg">Free, in your browser, on any phone or laptop. Sign-up stays optional.</p>
        <div className="flex flex-col gap-3 pt-2 sm:flex-row">
          <Link href="/games" className={cn(buttonVariants({ size: "lg" }), "group/arrow")}>
            Play Now
            <ArrowRight className="transition-transform duration-150 group-hover/arrow:translate-x-[3px]" aria-hidden="true" />
          </Link>
          <Link
            href="/#how-it-works"
            className={cn(
              buttonVariants({ size: "lg", variant: "outline" }),
              "border-background/25 bg-transparent text-background hover:bg-background/10 hover:text-background dark:border-background/25 dark:bg-transparent dark:hover:bg-background/10",
            )}
          >
            See How It Works
          </Link>
        </div>
      </div>
      <PandaHead crop className="pointer-events-none absolute -bottom-3 hidden w-56 rotate-[-8deg] sm:right-6 sm:block md:right-10 md:w-64" />
    </div>
  );
}

function GiantWordmark() {
  const letters = "babypandas".split("");
  return (
    <div aria-hidden="true" className="group/mark select-none" translate="no">
      {/* The word is about 5.38em wide: size it to fill the content width, scrollbar included. */}
      <div
        className="relative inline-flex pt-[0.22em] pb-[0.14em] font-heading leading-[0.8] font-black tracking-[-0.045em]"
        style={{ fontSize: "calc((min(100vw, 73rem) - 4rem) / 5.4)" }}
      >
        <span className="absolute top-0 left-[0.02em] size-[0.3em] rounded-full bg-foreground transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)] group-hover/mark:-translate-y-[0.05em] motion-reduce:transition-none" />
        <span className="absolute top-0 left-[1.66em] size-[0.3em] rounded-full bg-foreground transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)] group-hover/mark:-translate-y-[0.05em] motion-reduce:transition-none" />
        {letters.map((letter, i) => (
          <span
            key={i}
            className={cn(
              "inline-block transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)] group-hover/mark:-translate-y-[0.07em] motion-reduce:transition-none motion-reduce:group-hover/mark:translate-y-0",
              i >= 4 && "text-primary",
            )}
            style={{ transitionDelay: `${i * 35}ms` }}
          >
            {letter}
          </span>
        ))}
      </div>
    </div>
  );
}

export function SiteFooter() {
  const games = catalogEntries();
  const explore = [
    { href: "/games", label: "All games" },
    { href: "/#featured", label: "Featured games" },
    { href: "/#how-it-works", label: "How it works" },
    { href: "/#ways-to-play", label: "Ways to play" },
    { href: "/me", label: "Your stats" },
  ];

  return (
    <footer className="mt-auto pt-8 sm:pt-12">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <CallToAction />
      </div>

      <div className="mt-16 border-t border-border/60 sm:mt-24">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 pt-10 sm:px-6 lg:grid-cols-[1fr_2.4fr_0.7fr] lg:pt-12">
          <div className="max-w-sm space-y-3">
            <p className="font-heading text-2xl leading-snug font-extrabold sm:text-3xl">Your online free gaming hangout zone</p>
            <p className="text-sm text-muted-foreground">
              Games for 1 to 16 players. Play as a guest, or sign in later to keep your stats.
            </p>
          </div>

          <nav aria-labelledby="footer-games" className="space-y-3">
            <p id="footer-games" className="text-sm font-bold text-muted-foreground">
              Games
            </p>
            <ul className="grid grid-cols-2 gap-x-4 sm:grid-cols-3 sm:gap-x-6">
              {games.map(({ meta, status }) => (
                <li key={meta.slug}>
                  {status === "available" ? (
                    <Link href={`/games/${meta.slug}`} className={linkClass}>
                      {meta.name}
                    </Link>
                  ) : (
                    <span className={cn(linkClass, "cursor-default text-muted-foreground hover:text-muted-foreground")}>
                      {meta.name}
                      <span className="rounded-full bg-highlight-soft px-1.5 py-0.5 whitespace-nowrap text-[0.65rem] font-bold text-highlight-soft-foreground">
                        Soon
                      </span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-labelledby="footer-explore" className="space-y-3">
            <p id="footer-explore" className="text-sm font-bold text-muted-foreground">
              Explore
            </p>
            <ul className="grid grid-cols-2 gap-x-6 lg:grid-cols-1">
              {explore.map(({ href, label }) => (
                <li key={href}>
                  <Link href={href} className={linkClass}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="mx-auto w-full max-w-6xl overflow-hidden px-4 pt-12 pb-4 sm:px-6 sm:pt-16">
          <GiantWordmark />
        </div>

        <div className="border-t border-border/60">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-2 px-4 py-4 text-xs text-muted-foreground sm:grid-cols-3 sm:px-6">
            <p className="order-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 sm:order-1 sm:justify-start">
              <span>
                © <CopyrightYear /> <span translate="no">{site.name}</span>
              </span>
              <VisitorCounter />
            </p>
            <p className="order-1 inline-flex items-center justify-center gap-1.5 sm:order-2">
              Created with love
              <Heart className="size-3.5 fill-highlight text-highlight" aria-hidden="true" />
              by
              <a
                href="https://github.com/unboundedraj"
                target="_blank"
                rel="noopener noreferrer"
                translate="no"
                className="inline-flex min-h-11 items-center gap-1 rounded-md font-bold text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <GitHubMark className="size-3.5" />
                unboundedraj
                <span className="sr-only">on GitHub (opens in a new tab)</span>
              </a>
            </p>
            <p className="order-3 text-center sm:text-right">
              <a
                href="#main"
                className="inline-flex min-h-11 items-center gap-1 rounded-md font-bold outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                Back to top
                <ArrowUp className="size-3.5" aria-hidden="true" />
              </a>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}

import Link from "next/link";
import { Heart } from "lucide-react";
import { navLinks, site } from "@/lib/site";
import { Wordmark } from "./wordmark";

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

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border/60">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 md:flex-row md:items-start md:justify-between">
        <div className="max-w-sm space-y-3">
          <Wordmark />
          <p className="text-sm text-muted-foreground">
            Your online free gaming hangout zone. Games for 2 to 4 players; names and settings stay on this device.
          </p>
        </div>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm font-bold">
            {navLinks.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="inline-flex min-h-11 items-center rounded-md text-muted-foreground underline-offset-4 transition-colors duration-150 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-1.5 border-t border-border/60 px-4 py-6 text-center text-xs text-muted-foreground sm:px-6">
        <p className="inline-flex items-center gap-1.5">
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
        <p>
          © <CopyrightYear /> <span translate="no">{site.name}</span>
        </p>
      </div>
    </footer>
  );
}

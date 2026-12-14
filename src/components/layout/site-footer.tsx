import Link from "next/link";
import { Heart } from "lucide-react";
import { navLinks, site } from "@/lib/site";
import { Wordmark } from "./wordmark";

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
            Free games for 2 to 4 players. No accounts: names and settings stay on this device.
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
          by <span translate="no" className="font-bold text-foreground">unboundedraj</span>
        </p>
        <p>
          © <CopyrightYear /> <span translate="no">{site.name}</span>
        </p>
      </div>
    </footer>
  );
}

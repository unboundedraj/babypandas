import { MobileNav, NavLinks } from "./nav-links";
import { AccountMenu } from "@/components/account/account-menu";
import { SettingsDialog } from "@/components/settings/settings-dialog";
import { MuteToggle } from "./mute-toggle";
import { ThemeToggle } from "./theme-toggle";
import { Wordmark } from "./wordmark";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-primary px-4 py-2 font-bold text-primary-foreground focus:not-sr-only focus:absolute focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Wordmark className="bp-header-mark" />
          <NavLinks />
        </div>
        <div className="flex items-center gap-0.5">
          <span className="hidden items-center gap-0.5 sm:flex">
            <MuteToggle />
            <ThemeToggle />
          </span>
          <MobileNav />
          <SettingsDialog />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}

"use client";

import Link from "next/link";
import { Laptop, Moon, Settings, Sun, Trash2, X } from "lucide-react";
import { useTheme } from "next-themes";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { useLocalStore } from "@/hooks/use-local-store";
import { useMuted, usePlayerNames, useRecentGames } from "@/hooks/use-settings";
import { REDUCE_QUERY, type MotionPreference } from "@/lib/motion";
import { settings } from "@/lib/settings";
import { playSound } from "@/lib/sound";

const themes = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "Device", Icon: Laptop },
] as const;

const motionOptions: { value: MotionPreference; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
];

function subscribeDevice(onChange: () => void) {
  const mql = window.matchMedia(REDUCE_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-bold">{title}</p>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function SettingsDialog() {
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useMuted();
  const names = usePlayerNames();
  const recent = useRecentGames();
  const { theme, setTheme } = useTheme();
  const motion = useLocalStore(settings.motion);
  const deviceReduces = useSyncExternalStore(subscribeDevice, () => window.matchMedia(REDUCE_QUERY).matches, () => false);
  const motionHint =
    motion === "auto"
      ? deviceReduces
        ? "Auto: your device asks for less motion, so things stay still. Choose On to see them."
        : "Auto follows your device's motion setting."
      : motion === "on"
        ? "Pandas, page transitions, scroll effects and confetti always play."
        : "Everything stays still.";

  function toggleSound() {
    setMuted(!muted);
    if (muted) playSound("unmute");
  }

  function resetAll() {
    const before = { muted, names, recent, theme, motion };
    settings.resetAll();
    setTheme("system");
    toast.success("Saved data cleared from this device.", {
      action: {
        label: "Undo",
        onClick: () => {
          settings.muted.set(before.muted);
          settings.playerNames.set(before.names);
          settings.recentGames.set(before.recent);
          settings.motion.set(before.motion);
          setTheme(before.theme ?? "system");
        },
      },
    });
  }

  function clearHistory() {
    const before = recent;
    settings.recentGames.reset();
    toast.success("Recent games cleared.", {
      action: { label: "Undo", onClick: () => settings.recentGames.set(before) },
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="ghost" size="icon-lg" aria-label="Open settings">
            <Settings className="size-5" aria-hidden="true" />
          </Button>
        }
      />
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto overscroll-contain rounded-3xl p-6 shadow-clay-lift sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-2xl font-black">Settings</DialogTitle>
          <DialogDescription>Saved in this browser. No account needed.</DialogDescription>
        </DialogHeader>

        <Row title="Sound effects" hint="Move, win and draw sounds.">
          <button
            type="button"
            role="switch"
            aria-checked={!muted}
            aria-label="Sound effects"
            onClick={toggleSound}
            className="group/switch relative inline-flex h-8 w-14 items-center rounded-full bg-input p-1 shadow-[inset_0_1px_2px_oklch(0_0_0/0.15)] transition-colors duration-150 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:bg-primary"
          >
            <span className="size-6 rounded-full bg-white shadow-sm transition-transform duration-180 ease-[cubic-bezier(.2,.8,.2,1)] group-aria-checked/switch:translate-x-6" />
          </button>
        </Row>

        <Row title="Theme">
          <div role="radiogroup" aria-label="Theme" className="flex gap-1 rounded-full bg-muted p-1">
            {themes.map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={theme === value}
                onClick={() => setTheme(value)}
                className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-muted-foreground transition-[color,background-color,box-shadow] duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:bg-card aria-checked:text-foreground aria-checked:shadow-clay"
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </Row>

        <Row title="Animations" hint={motionHint}>
          <div role="radiogroup" aria-label="Animations" className="flex gap-1 rounded-full bg-muted p-1">
            {motionOptions.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={motion === value}
                onClick={() => settings.motion.set(value)}
                className="inline-flex h-10 min-w-14 items-center justify-center rounded-full px-3 text-sm font-bold text-muted-foreground transition-[color,background-color,box-shadow] duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:bg-card aria-checked:text-foreground aria-checked:shadow-clay"
              >
                {label}
              </button>
            ))}
          </div>
        </Row>

        <Separator />

        <div className="space-y-3">
          <div>
            <p className="font-bold">Saved player names</p>
            <p className="text-sm text-muted-foreground">Filled in for you when you set up a game.</p>
          </div>
          {names.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {names.map((name) => (
                <li key={name} className="inline-flex max-w-full items-center gap-1 rounded-full bg-secondary py-1 pr-1 pl-3 text-sm font-bold text-secondary-foreground">
                  <span className="truncate">{name}</span>
                  <button
                    type="button"
                    onClick={() => settings.forgetPlayerName(name)}
                    aria-label={`Forget ${name}`}
                    className="inline-flex size-7 shrink-0 items-center justify-center rounded-full transition-colors duration-150 outline-none hover:bg-foreground/10 focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground">No names saved yet.</p>
          )}
        </div>

        <Row title="Recent games" hint={recent.length === 1 ? "1 game remembered." : `${recent.length} games remembered.`}>
          <Button variant="outline" className="h-11" disabled={recent.length === 0} onClick={clearHistory}>
            Clear History
          </Button>
        </Row>

        <Separator />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Want your stats on every device?{" "}
            <Link href="/sign-in" onClick={() => setOpen(false)} className="font-bold text-foreground underline-offset-4 hover:underline">
              Sign in
            </Link>{" "}
            (optional).
          </p>
          <Button variant="destructive" className="h-11 shrink-0" onClick={resetAll}>
            <Trash2 aria-hidden="true" />
            Reset All
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

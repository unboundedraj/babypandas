"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { USERNAME_MAX, usernameProblem } from "@/lib/username";

type Availability = "idle" | "checking" | "free" | "taken";

export function UsernameForm({ suggestion, current, next }: { suggestion: string; current?: string | null; next: string }) {
  const router = useRouter();
  const [value, setValue] = useState(current ?? suggestion);
  const [availability, setAvailability] = useState<Availability>("idle");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const problem = usernameProblem(value);
  const unchanged = Boolean(current) && value.trim().toLowerCase() === current?.toLowerCase();

  useEffect(() => {
    if (problem || unchanged) return;
    let cancelled = false;
    const name = value.trim();
    const t = window.setTimeout(async () => {
      setAvailability("checking");
      const { data } = await authClient.isUsernameAvailable({ username: name });
      if (!cancelled) setAvailability(data?.available ? "free" : data ? "taken" : "idle");
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [value, problem, unchanged]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (problem) return setError(problem);
    if (unchanged) return router.push(next);
    setBusy(true);
    setError(null);
    const name = value.trim();
    const { error } = await authClient.updateUser({ username: name, displayUsername: name });
    setBusy(false);
    if (error) {
      return setError(
        error.code === "USERNAME_IS_ALREADY_TAKEN" ? "That username is taken. Try another." : (error.message ?? "Could not save the username."),
      );
    }
    router.push(next);
    router.refresh();
  }

  const hint = problem ?? (unchanged ? "This is your current username." : availability === "taken" ? "That username is taken. Try another." : availability === "free" ? "That username is free." : availability === "checking" ? "Checking…" : " ");

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="username" className="text-sm font-bold">
          Username
        </label>
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 font-bold text-muted-foreground" aria-hidden="true">
            @
          </span>
          <Input
            id="username"
            name="username"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setAvailability("idle");
              setError(null);
            }}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={USERNAME_MAX + 5}
            aria-describedby="username-hint"
            aria-invalid={Boolean(problem) || availability === "taken" || undefined}
            className="h-12 rounded-2xl pr-11 pl-9 text-base"
          />
          {!problem && !unchanged && availability === "free" && (
            <Check className="absolute top-1/2 right-4 size-5 -translate-y-1/2 text-player-3" aria-hidden="true" />
          )}
          {(problem || availability === "taken") && value && (
            <X className="absolute top-1/2 right-4 size-5 -translate-y-1/2 text-destructive" aria-hidden="true" />
          )}
        </div>
        <p id="username-hint" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
          {hint}
        </p>
      </div>
      {error && (
        <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-bold text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={busy || availability === "taken"}>
        {busy ? "Saving…" : current ? "Save Username" : "Choose Username"}
      </Button>
    </form>
  );
}

"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signIn, signUp } from "@/lib/auth-client";
import { safeNext } from "@/lib/safe-next";
import { cn } from "@/lib/utils";
import { useAuthStatus } from "./auth-status-provider";

type Mode = "sign-in" | "sign-up";

function GoogleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.27c0-.82-.07-1.6-.2-2.36H12v4.47h6.45a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.57-5.17 3.57-8.73z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.9l-3.88-3.01c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.27v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.6H1.27a12 12 0 0 0 0 10.8l4-3.11z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.44-3.44A11.97 11.97 0 0 0 12 0 12 12 0 0 0 1.27 6.6l4 3.11C6.22 6.86 8.87 4.75 12 4.75z" />
    </svg>
  );
}

const fieldClass = "h-12 rounded-2xl px-4 text-base";

export function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { enabled, google } = useAuthStatus();
  const next = safeNext(params.get("next"));
  const [mode, setMode] = useState<Mode>(params.get("mode") === "sign-up" ? "sign-up" : "sign-in");
  const [busy, setBusy] = useState<"email" | "google" | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!enabled) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-muted-foreground">Sign-in is not set up on this server yet. Every game works without an account.</p>
        <Link href="/games" className={cn(buttonVariants({ size: "lg" }), "w-full")}>
          Play as Guest
        </Link>
      </div>
    );
  }

  const welcome = `/welcome?next=${encodeURIComponent(next)}`;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    setError(null);
    setBusy("email");
    if (mode === "sign-up") {
      const { error } = await signUp.email({ email, password, name: email.split("@")[0] });
      setBusy(null);
      if (error) return setError(error.message ?? "Could not create the account. Try again.");
      router.push(welcome);
    } else {
      const { data, error } = await signIn.email({ email, password });
      setBusy(null);
      if (error) return setError(error.message ?? "Could not sign in. Check the email and password.");
      const hasUsername = Boolean((data?.user as { username?: string | null } | undefined)?.username);
      router.push(hasUsername ? next : welcome);
    }
    router.refresh();
  }

  async function onGoogle() {
    setError(null);
    setBusy("google");
    const { error } = await signIn.social({ provider: "google", callbackURL: welcome });
    if (error) {
      setBusy(null);
      setError(error.message ?? "Google sign-in did not start. Try again.");
    }
  }

  return (
    <div className="space-y-6">
      <div role="tablist" aria-label="Account" className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
        {(["sign-in", "sign-up"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className="h-11 rounded-full text-sm font-bold text-muted-foreground transition-[color,background-color,box-shadow] duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-selected:bg-card aria-selected:text-foreground aria-selected:shadow-clay"
          >
            {m === "sign-in" ? "Sign In" : "Create Account"}
          </button>
        ))}
      </div>

      {google && (
        <>
          <Button type="button" variant="outline" size="lg" className="w-full bg-card" onClick={onGoogle} disabled={busy !== null}>
            <GoogleMark className="size-5" />
            {busy === "google" ? "Opening Google…" : "Continue With Google"}
          </Button>
          <div className="flex items-center gap-3 text-xs font-bold text-muted-foreground" aria-hidden="true">
            <span className="h-px flex-1 bg-border" />
            or with email
            <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}

      <form onSubmit={onSubmit} className="space-y-4" noValidate={false}>
        <div className="space-y-2">
          <label htmlFor="email" className="text-sm font-bold">
            Email
          </label>
          <Input id="email" name="email" type="email" autoComplete="email" spellCheck={false} required placeholder="you@example.com…" className={fieldClass} />
        </div>
        <div className="space-y-2">
          <label htmlFor="password" className="text-sm font-bold">
            Password
          </label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
            required
            minLength={6}
            aria-describedby={mode === "sign-up" ? "password-hint" : undefined}
            className={fieldClass}
          />
          {mode === "sign-up" && (
            <p id="password-hint" className="text-sm text-muted-foreground">
              At least 6 characters. You pick a username next.
            </p>
          )}
        </div>
        {error && (
          <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-bold text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={busy !== null}>
          {busy === "email" ? (mode === "sign-up" ? "Creating Account…" : "Signing In…") : mode === "sign-up" ? "Create Account" : "Sign In"}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Rather not?{" "}
        <Link href={next === "/" ? "/games" : next} className="font-bold text-foreground underline-offset-4 hover:underline">
          Play as a guest
        </Link>
        . Guest games are saved on this device.
      </p>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Copy, Link2, Share2, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePlayerNames } from "@/hooks/use-settings";
import { displayName, useSession } from "@/lib/auth-client";
import type { RoomStatus } from "@/lib/rooms/transport";
import { MAX_NAME_LENGTH, settings } from "@/lib/settings";

/**
 * The name to join a room with: the one typed in the name step, else the
 * signed-in username or the last name used on this device. `ready` is false
 * while the session is still loading, so nobody joins under the wrong name.
 */
export function useJoinName() {
  const [typed, setTyped] = useState<string | null>(null);
  const saved = usePlayerNames();
  const { data: session, isPending } = useSession();
  const auto = session?.user ? displayName(session.user) : saved[0];
  const name = typed ?? auto ?? null;
  return { name, ready: Boolean(typed) || !isPending, setName: setTyped };
}

export function NameGate({ code, onJoin }: { code: string; onJoin(name: string): void }) {
  const saved = usePlayerNames();
  const { data: session } = useSession();
  const suggestion = session?.user ? displayName(session.user) : (saved[0] ?? "");
  const [typed, setTyped] = useState<string | null>(null);
  const value = typed ?? suggestion;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const name = value.trim() || "Player";
        settings.rememberPlayerNames([name]);
        onJoin(name);
      }}
      className="mx-auto flex max-w-sm flex-col gap-4 rounded-[2rem] border border-border bg-card p-6 shadow-clay-lift"
    >
      <h1 className="bp-display text-4xl">Join room {code}</h1>
      <label htmlFor="room-name" className="text-sm font-bold">
        Your name
      </label>
      <Input id="room-name" value={value} onChange={(e) => setTyped(e.target.value)} maxLength={MAX_NAME_LENGTH} autoComplete="nickname" placeholder="Your name…" className="h-12 rounded-full px-4 text-base" />
      <Button type="submit" size="lg">
        Join Room
      </Button>
    </form>
  );
}

export function ShareBox({ code, shareTitle }: { code: string; shareTitle: string }) {
  const [copied, setCopied] = useState(false);
  const link = typeof window === "undefined" ? `/room/${code}` : `${window.location.origin}/room/${code}`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Link copied. Send it to your friends.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Select the link and copy it instead.");
    }
  }
  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  return (
    <div className="space-y-3 rounded-3xl border border-border bg-card p-5 shadow-clay">
      <p className="bp-pixel text-xs text-muted-foreground">Room code</p>
      <p className="font-mono text-4xl font-black tracking-[0.2em]" translate="no">
        {code}
      </p>
      <p className="flex items-center gap-2 truncate text-sm text-muted-foreground">
        <Link2 className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{link}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="h-11" onClick={copy}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied ? "Copied" : "Copy Link"}
        </Button>
        {canShare && (
          <Button variant="outline" className="h-11" onClick={() => navigator.share({ title: shareTitle, url: link }).catch(() => {})}>
            <Share2 aria-hidden="true" />
            Share Link
          </Button>
        )}
      </div>
    </div>
  );
}

/** Shown while the socket isn't open. */
export function ConnectionChip({ status }: { status: RoomStatus }) {
  if (status === "open") return null;
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-sm font-bold text-muted-foreground" aria-live="polite">
      <WifiOff className="size-4" aria-hidden="true" />
      {status === "connecting" ? "Connecting…" : "Disconnected"}
    </span>
  );
}

export function RoomMessage({ title, text, href, action, children }: { title: string; text: string; href: string; action: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <h1 className="bp-display mb-3 text-4xl">{title}</h1>
      <p className="mb-6 text-muted-foreground">{text}</p>
      <div className="flex flex-col items-center justify-center gap-2 sm:flex-row">
        {children}
        <Link href={href} className={buttonVariants({ size: "lg" })}>
          {action}
        </Link>
      </div>
    </div>
  );
}

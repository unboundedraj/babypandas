"use client";

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { useHistory } from "@/hooks/use-settings";
import { cn } from "@/lib/utils";
import { useAuthStatus } from "./auth-status-provider";
import { StatsView } from "./stats-view";

export function GuestStats() {
  const history = useHistory();
  const { enabled } = useAuthStatus();
  return (
    <div className="space-y-8">
      {enabled && (
        <div className="flex flex-col gap-4 rounded-3xl border border-border bg-secondary/60 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            <span className="font-bold">Playing as a guest.</span> These stats live on this device only. Sign in to keep them on
            every device.
          </p>
          <Link href="/sign-in?next=/me" className={cn(buttonVariants(), "h-11 shrink-0")}>
            Sign In to Save
          </Link>
        </div>
      )}
      <StatsView records={history} />
    </div>
  );
}

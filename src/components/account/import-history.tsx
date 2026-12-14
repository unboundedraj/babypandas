"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { HardDriveUpload } from "lucide-react";
import { toast } from "sonner";
import { saveGames } from "@/app/actions/stats";
import { Button } from "@/components/ui/button";
import { useHistory } from "@/hooks/use-settings";
import { settings } from "@/lib/settings";

const CHUNK = 200;

/** Offer to move games played as a guest on this device into the account. */
export function ImportHistory() {
  const router = useRouter();
  const history = useHistory();
  const [busy, setBusy] = useState(false);
  if (history.length === 0) return null;

  async function importAll() {
    setBusy(true);
    let saved = 0;
    for (let i = 0; i < history.length; i += CHUNK) {
      const result = await saveGames(history.slice(i, i + CHUNK)).catch(() => null);
      if (!result?.ok) {
        setBusy(false);
        toast.error("Could not add your games right now. They are still on this device; try again later.");
        return;
      }
      saved += result.saved;
    }
    settings.history.reset();
    setBusy(false);
    toast.success(saved === 1 ? "1 game added to your account." : `${saved} games added to your account.`);
    router.refresh();
  }

  return (
    <div className="@container rounded-3xl border border-border bg-highlight-soft/60 p-5">
      <div className="flex flex-col gap-4 @lg:flex-row @lg:items-center @lg:justify-between">
      <div className="flex items-start gap-3">
        <HardDriveUpload className="mt-0.5 size-5 shrink-0 text-highlight-soft-foreground" aria-hidden="true" />
        <p className="text-sm">
          <span className="font-bold">
            {history.length === 1 ? "1 game" : `${history.length} games`} played as a guest on this device.
          </span>{" "}
          Add them to your account to keep them everywhere.
        </p>
      </div>
      <Button variant="highlight" className="h-11 shrink-0" onClick={importAll} disabled={busy}>
        {busy ? "Adding…" : "Add to My Account"}
      </Button>
      </div>
    </div>
  );
}

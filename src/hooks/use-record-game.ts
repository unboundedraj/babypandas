"use client";

import { useCallback } from "react";
import { saveGames } from "@/app/actions/stats";
import { useSession } from "@/lib/auth-client";
import { settings } from "@/lib/settings";
import type { GameRecord } from "@/lib/stats/types";

/**
 * Save a finished game: to the account when signed in, otherwise (or if the
 * server can't be reached) to this device. Resolves to where it was saved.
 */
export function useRecordGame() {
  const { data } = useSession();
  const signedIn = Boolean(data?.user);
  return useCallback(
    async (record: GameRecord): Promise<"account" | "device"> => {
      if (signedIn) {
        const result = await saveGames([record]).catch(() => null);
        if (result?.ok) return "account";
      }
      settings.addToHistory(record);
      return "device";
    },
    [signedIn],
  );
}

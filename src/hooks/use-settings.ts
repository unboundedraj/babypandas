"use client";

import { useCallback } from "react";
import { settings } from "@/lib/settings";
import { useLocalStore } from "./use-local-store";

export function useMuted() {
  const muted = useLocalStore(settings.muted);
  const setMuted = useCallback((value: boolean) => settings.muted.set(value), []);
  return [muted, setMuted] as const;
}

export function usePlayerNames() {
  return useLocalStore(settings.playerNames);
}

export function useRecentGames() {
  return useLocalStore(settings.recentGames);
}

export function useHistory() {
  return useLocalStore(settings.history);
}

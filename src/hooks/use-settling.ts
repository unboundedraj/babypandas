"use client";

import { useEffect, useState } from "react";
import type { AnyTurnGame } from "@/games/types";
import { motionReducedNow } from "@/lib/motion";

/**
 * True while the game's last move is still being shown (e.g. pool balls
 * rolling; see `GameDefinition.settle`). The state a page loads with counts as
 * already shown; with reduced motion nothing waits.
 */
export function useSettling(game: AnyTurnGame, state: unknown): boolean {
  const info = game.settle?.(state) ?? null;
  const key = info?.key ?? null;
  const [shown, setShown] = useState(key);
  const ms = info && !motionReducedNow() ? info.ms : 0;
  const settling = key !== shown && ms > 0;
  useEffect(() => {
    if (key === shown) return;
    const timer = window.setTimeout(() => setShown(key), settling ? ms : 0);
    return () => window.clearTimeout(timer);
  }, [key, shown, ms, settling]);
  return settling;
}

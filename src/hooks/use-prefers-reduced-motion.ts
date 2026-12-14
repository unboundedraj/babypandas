"use client";

import { useSyncExternalStore } from "react";
import { MOTION_ATTR, motionReducedNow } from "@/lib/motion";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: [MOTION_ATTR] });
  return () => observer.disconnect();
}

/**
 * Whether to keep things still: the player's Animations setting, or the
 * device's reduced-motion setting on "Auto". Hydration-safe (false on the
 * server and during hydration).
 */
export function usePrefersReducedMotion() {
  return useSyncExternalStore(subscribe, motionReducedNow, () => false);
}

"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useLocalStore } from "@/hooks/use-local-store";
import { MOTION_ATTR, REDUCE_QUERY, shouldReduceMotion } from "@/lib/motion";
import { settings } from "@/lib/settings";

function subscribeDevice(onChange: () => void) {
  const mql = window.matchMedia(REDUCE_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

/** Keeps <html data-reduce-motion> in step with the setting and the device. */
export function MotionSync() {
  const pref = useLocalStore(settings.motion);
  const deviceReduces = useSyncExternalStore(subscribeDevice, () => window.matchMedia(REDUCE_QUERY).matches, () => false);
  useEffect(() => {
    document.documentElement.toggleAttribute(MOTION_ATTR, shouldReduceMotion(pref, deviceReduces));
  }, [pref, deviceReduces]);
  return null;
}

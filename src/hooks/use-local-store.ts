"use client";

import { useSyncExternalStore } from "react";
import type { LocalStore } from "@/lib/storage";

/** Read a LocalStore and re-render when it changes (also across tabs). */
export function useLocalStore<T>(store: LocalStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.getServerSnapshot);
}

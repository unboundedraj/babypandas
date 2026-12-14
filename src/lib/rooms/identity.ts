"use client";

import { STORAGE_PREFIX } from "@/lib/storage";

const KEY = `${STORAGE_PREFIX}player-id`;

/** A random id for this browser, so a reloaded page keeps its seat in a room. Not linked to any account. */
export function playerId(): string {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && /^[\w-]{6,64}$/.test(saved)) return saved;
    const id = `p-${crypto.randomUUID()}`;
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    return `p-${Math.random().toString(36).slice(2, 12)}`;
  }
}

export const roomCreateKey = (code: string) => `${STORAGE_PREFIX}room-create:${code}`;

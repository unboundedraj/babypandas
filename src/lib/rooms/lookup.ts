"use client";

import { ROOMS_HOST } from "./transport";

/** Which turn-based game a room code belongs to, or null (no such room: it's a jigsaw room or a new one). */
export async function lookupTurnRoom(code: string, signal?: AbortSignal): Promise<string | null> {
  if (!ROOMS_HOST) return null;
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(ROOMS_HOST);
  const res = await fetch(`${local ? "http" : "https"}://${ROOMS_HOST}/parties/turn-room/${code}`, { signal, cache: "no-store" });
  if (!res.ok) throw new Error(`Room lookup failed (${res.status})`);
  const data = (await res.json()) as { slug?: unknown };
  return typeof data.slug === "string" ? data.slug : null;
}

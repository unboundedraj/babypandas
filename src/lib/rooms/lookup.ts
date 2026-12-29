"use client";

import { ROOMS_HOST } from "./transport";

async function ask(party: string, code: string, signal?: AbortSignal): Promise<string | null> {
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(ROOMS_HOST!);
  const res = await fetch(`${local ? "http" : "https"}://${ROOMS_HOST}/parties/${party}/${code}`, { signal, cache: "no-store" });
  if (!res.ok) throw new Error(`Room lookup failed (${res.status})`);
  const data = (await res.json()) as { slug?: unknown };
  return typeof data.slug === "string" ? data.slug : null;
}

/**
 * Which game a room code belongs to: a turn-based game's slug, "charades",
 * "rock-blaster", "panda-tanks", "panda-scribble", or null (no such room: it's a jigsaw room or a new one).
 */
export async function lookupTurnRoom(code: string, signal?: AbortSignal): Promise<string | null> {
  if (!ROOMS_HOST) return null;
  const [turn, charades, rocks, tanks, scribble] = await Promise.all([ask("turn-room", code, signal), ask("charades-room", code, signal), ask("rock-room", code, signal), ask("tank-room", code, signal), ask("scribble-room", code, signal)]);
  return turn ?? charades ?? rocks ?? tanks ?? scribble;
}

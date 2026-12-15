"use client";

import { STUN_ONLY, type RelayStatus } from "@/games/charades/relay";
import { ROOMS_HOST } from "./transport";

/**
 * The room server's video relay endpoints. Any failure falls back to the free
 * setting: online stays open, video uses STUN only (never the paid relay).
 */
const base = () => (ROOMS_HOST ? `${/^(localhost|127\.0\.0\.1)(:|$)/.test(ROOMS_HOST) ? "http" : "https"}://${ROOMS_HOST}` : null);

export async function getRelayStatus(signal?: AbortSignal): Promise<RelayStatus> {
  const url = base();
  if (!url) return { online: true, relay: false };
  try {
    const res = await fetch(`${url}/relay/status`, { signal, cache: "no-store" });
    const j = (await res.json()) as Partial<RelayStatus>;
    return { online: j.online !== false, relay: j.relay === true };
  } catch {
    return { online: true, relay: false };
  }
}

export async function getIceServers(): Promise<RTCIceServer[]> {
  const url = base();
  if (!url) return STUN_ONLY;
  try {
    const res = await fetch(`${url}/relay/ice`, { method: "POST", cache: "no-store" });
    const j = (await res.json()) as { iceServers?: RTCIceServer[] };
    return Array.isArray(j.iceServers) && j.iceServers.length ? j.iceServers : STUN_ONLY;
  } catch {
    return STUN_ONLY;
  }
}

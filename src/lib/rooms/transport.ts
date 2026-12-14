"use client";

import { PartySocket } from "partysocket";

/**
 * The connection to a room. Kept behind this small interface so the realtime
 * provider (today: PartyServer on Cloudflare Durable Objects) can be swapped.
 */
export type RoomStatus = "connecting" | "open" | "closed";

export interface RoomTransport {
  send(message: unknown): void;
  onMessage(listener: (message: unknown) => void): () => void;
  onStatus(listener: (status: RoomStatus) => void): () => void;
  close(): void;
}

/** Host of the room server, e.g. "babypandas-rooms.<you>.workers.dev". Rooms are off without it. */
export const ROOMS_HOST = process.env.NEXT_PUBLIC_PARTY_HOST || null;
export const roomsEnabled = Boolean(ROOMS_HOST);

export function connectRoom(party: string, code: string): RoomTransport {
  if (!ROOMS_HOST) throw new Error("Rooms are not set up (NEXT_PUBLIC_PARTY_HOST).");
  const socket = new PartySocket({ host: ROOMS_HOST, party, room: code });
  const statusListeners = new Set<(s: RoomStatus) => void>();
  const emit = (s: RoomStatus) => statusListeners.forEach((l) => l(s));
  socket.addEventListener("open", () => emit("open"));
  socket.addEventListener("close", () => emit(socket.readyState === WebSocket.CLOSED ? "closed" : "connecting"));
  return {
    send: (message) => socket.send(JSON.stringify(message)),
    onMessage(listener) {
      const handler = (e: MessageEvent) => {
        try {
          listener(JSON.parse(String(e.data)));
        } catch {
          // ignore malformed messages
        }
      };
      socket.addEventListener("message", handler);
      return () => socket.removeEventListener("message", handler);
    },
    onStatus(listener) {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },
    close: () => socket.close(),
  };
}

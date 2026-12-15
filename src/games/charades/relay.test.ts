import { describe, expect, it } from "vitest";
import { GB, RELAY_LIMIT_BYTES, parseIceServers, parseUsage, relayStatus, usageQuery } from "./relay";

const usage = (...bytes: number[]) => ({ data: { viewer: { accounts: [{ callsTurnUsageAdaptiveGroups: bytes.map((b) => ({ sum: { egressBytes: b } })) }] } } });

describe("relay budget", () => {
  it("stays under the free 1,000 GB", () => {
    expect(RELAY_LIMIT_BYTES).toBeLessThan(1000 * GB);
  });

  it("hands out relay logins only under the limit, and pauses at it", () => {
    expect(relayStatus(true, 0)).toEqual({ online: true, relay: true });
    expect(relayStatus(true, RELAY_LIMIT_BYTES - 1)).toEqual({ online: true, relay: true });
    expect(relayStatus(true, RELAY_LIMIT_BYTES)).toEqual({ online: false, relay: false });
    expect(relayStatus(true, 5000 * GB)).toEqual({ online: false, relay: false });
  });

  it("no keys, or usage it can't read: free STUN only, never the relay", () => {
    expect(relayStatus(false, 0)).toEqual({ online: true, relay: false });
    expect(relayStatus(true, null)).toEqual({ online: true, relay: false });
  });

  it("adds up egress, and refuses anything unclear", () => {
    expect(parseUsage(usage(10, 32))).toBe(42);
    expect(parseUsage(usage())).toBe(0);
    expect(parseUsage({ errors: [{ message: "no" }], data: null })).toBeNull();
    expect(parseUsage({ data: { viewer: { accounts: [] } } })).toBeNull();
    expect(parseUsage(usage(-1))).toBeNull();
    expect(parseUsage({ data: { viewer: { accounts: [{ callsTurnUsageAdaptiveGroups: [{ sum: { egressBytes: "9" } }] }] } } })).toBeNull();
    expect(parseUsage(null)).toBeNull();
  });

  it("asks for the last 31 days of the right account", () => {
    const q = usageQuery("2f0af445115e3d8abfb38a210f752739", Date.UTC(2026, 11, 15));
    expect(q).toContain('accountTag: "2f0af445115e3d8abfb38a210f752739"');
    expect(q).toContain('date_geq: "2026-11-14"');
    expect(q).toContain("egressBytes");
    expect(() => usageQuery('x" } evil', 0)).toThrow();
  });

  it("reads ICE servers from Cloudflare's answer", () => {
    const answer = {
      iceServers: [
        { urls: ["stun:stun.cloudflare.com:3478"] },
        { urls: ["turn:turn.cloudflare.com:3478?transport=udp"], username: "u", credential: "c" },
      ],
    };
    expect(parseIceServers(answer)).toEqual(answer.iceServers);
    expect(parseIceServers({ iceServers: [] })).toBeNull();
    expect(parseIceServers({ iceServers: [{ urls: 5 }] })).toBeNull();
    expect(parseIceServers({})).toBeNull();
  });
});

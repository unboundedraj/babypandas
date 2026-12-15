/**
 * The video relay budget (Cloudflare Realtime TURN). Pure helpers, used by the
 * room server (party/server.ts → RelayBudget) and tested here.
 *
 * Cloudflare gives 1,000 GB of TURN egress free each month and bills beyond
 * that. To never pay: relay credentials are handed out only while the account's
 * TURN egress over the last 31 days is under RELAY_LIMIT_BYTES (900 GB). Any
 * billing month falls inside some 31-day window, so it stays under the free
 * allowance. When the numbers can't be read, no relay is handed out (video
 * then uses only free STUN). At the limit, online Dumb Charades pauses.
 */

export const GB = 1_000_000_000;
export const RELAY_LIMIT_BYTES = 900 * GB;
export const WINDOW_DAYS = 31;
/** Relay logins live this long (Cloudflare allows up to 48 hours). */
export const RELAY_TTL_SECONDS = 3600;
/** Usage is read again after this long. Cloudflare's analytics lag about 30 seconds. */
export const USAGE_MAX_AGE_MS = 5 * 60 * 1000;

/** Free STUN servers: always fine to use, never billed. */
export const STUN_ONLY: RTCIceServerLike[] = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];

export interface RTCIceServerLike {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface RelayStatus {
  /** Online Dumb Charades is open (false once the month's relay budget is used). */
  online: boolean;
  /** Relay (TURN) logins are being handed out. */
  relay: boolean;
}

/** What to do with a usage reading: null means it couldn't be read. */
export function relayStatus(configured: boolean, bytes: number | null): RelayStatus {
  if (!configured || bytes === null) return { online: true, relay: false };
  if (bytes >= RELAY_LIMIT_BYTES) return { online: false, relay: false };
  return { online: true, relay: true };
}

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** GraphQL query for the account's TURN egress bytes over the last WINDOW_DAYS days (inclusive dates). */
export function usageQuery(accountId: string, now: number): string {
  if (!/^[a-f0-9]{32}$/.test(accountId)) throw new Error("Bad account id");
  const from = iso(now - WINDOW_DAYS * 86_400_000);
  const to = iso(now + 86_400_000);
  return `query { viewer { accounts(filter: { accountTag: "${accountId}" }) { callsTurnUsageAdaptiveGroups(filter: { date_geq: "${from}", date_leq: "${to}" }, limit: 10000) { sum { egressBytes } } } } }`;
}

/** Total egress bytes from the GraphQL response, or null if it isn't a clean answer. */
export function parseUsage(json: unknown): number | null {
  const j = json as { data?: { viewer?: { accounts?: { callsTurnUsageAdaptiveGroups?: { sum?: { egressBytes?: unknown } }[] }[] } }; errors?: unknown[] } | null;
  if (!j || (Array.isArray(j.errors) && j.errors.length > 0)) return null;
  const accounts = j.data?.viewer?.accounts;
  if (!Array.isArray(accounts) || accounts.length !== 1) return null;
  const groups = accounts[0].callsTurnUsageAdaptiveGroups;
  if (!Array.isArray(groups)) return null;
  let total = 0;
  for (const g of groups) {
    const n = g.sum?.egressBytes;
    if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return null;
    total += n;
  }
  return total;
}

/** ICE servers from Cloudflare's generate-ice-servers answer, or null. */
export function parseIceServers(json: unknown): RTCIceServerLike[] | null {
  const list = (json as { iceServers?: unknown } | null)?.iceServers;
  if (!Array.isArray(list) || list.length === 0) return null;
  const out: RTCIceServerLike[] = [];
  for (const s of list) {
    if (!s || typeof s !== "object") return null;
    const { urls, username, credential } = s as Record<string, unknown>;
    const okUrls = typeof urls === "string" || (Array.isArray(urls) && urls.every((u) => typeof u === "string"));
    if (!okUrls) return null;
    out.push({ urls: urls as string | string[], ...(typeof username === "string" ? { username } : {}), ...(typeof credential === "string" ? { credential } : {}) });
  }
  return out;
}

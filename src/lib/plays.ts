/**
 * How many times each game has been played: one MongoDB document per
 * environment (like the visit counter), holding a count per game slug.
 * Stores nothing but numbers.
 */
export function playsKey(env: string | undefined = process.env.VERCEL_ENV): string {
  return `plays:${env === "production" || env === "preview" ? env : "development"}`;
}

/** A game slug as the site uses it: lower-case words joined by dashes. */
export const isSlug = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) && v.length <= 40;

/** Games ordered by plays (most first); ties keep their usual order. */
export function byPlays<T extends { meta: { slug: string } }>(entries: T[], counts: Record<string, number>): T[] {
  return entries
    .map((e, i) => ({ e, i, n: counts[e.meta.slug] ?? 0 }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .map((x) => x.e);
}

/** "1 play", "1,234 plays". */
export const playsLabel = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "play" : "plays"}`;

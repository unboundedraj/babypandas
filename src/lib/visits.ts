/**
 * Site-wide visit counter: one MongoDB document per environment, so local
 * development and preview deployments never inflate the live count.
 * Stores nothing but a number.
 */

/** Document id for this deployment: "visits:production", "visits:preview" or "visits:development". */
export function visitKey(env: string | undefined = process.env.VERCEL_ENV): string {
  return `visits:${env === "production" || env === "preview" ? env : "development"}`;
}

/** Only count requests sent by the site's own pages (blocks casual inflation from elsewhere). */
export function isSameOrigin(origin: string | null, host: string | null): boolean {
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export const VISIT_SESSION_KEY = "babypandas:visit-counted";

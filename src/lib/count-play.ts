/** Tell the site a game was played (fire and forget; failures are ignored). */
export function countPlay(slug: string) {
  if (typeof window === "undefined") return;
  try {
    void fetch("/api/plays", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug }), keepalive: true }).catch(() => {});
  } catch {
    // Counting must never get in the way of playing.
  }
}

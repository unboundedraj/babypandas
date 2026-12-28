import { connection } from "next/server";
import { catalogEntries } from "@/games/catalog";
import { isSlug, playsKey } from "@/lib/plays";
import { playCounts, playsCollection } from "@/lib/plays-server";
import { isSameOrigin } from "@/lib/visits";

const noStore = { "Cache-Control": "no-store" };

/** Play counts by game. */
export async function GET() {
  await connection();
  return Response.json({ counts: await playCounts() }, { headers: noStore });
}

/** Count one play of a game: `{ "slug": "ludo" }`. Only the site's own pages, and only real games. */
export async function POST(request: Request) {
  await connection();
  if (!process.env.MONGODB_URI) return Response.json({ ok: false }, { headers: noStore });
  if (!isSameOrigin(request.headers.get("origin"), request.headers.get("host"))) {
    return Response.json({ error: "Not allowed" }, { status: 403, headers: noStore });
  }
  let slug: unknown;
  try {
    slug = ((await request.json()) as { slug?: unknown }).slug;
  } catch {
    slug = null;
  }
  if (!isSlug(slug) || !catalogEntries().some((e) => e.status === "available" && e.meta.slug === slug)) {
    return Response.json({ error: "Unknown game" }, { status: 400, headers: noStore });
  }
  try {
    await playsCollection().updateOne({ _id: playsKey() }, { $inc: { [`counts.${slug}`]: 1 }, $set: { updatedAt: new Date() } }, { upsert: true });
    return Response.json({ ok: true }, { headers: noStore });
  } catch (error) {
    console.error("plays POST failed", error);
    return Response.json({ ok: false }, { status: 500, headers: noStore });
  }
}

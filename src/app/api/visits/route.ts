import { connection } from "next/server";
import { mongoDb } from "@/lib/db";
import { isSameOrigin, visitKey } from "@/lib/visits";

interface CounterDoc {
  _id: string;
  count: number;
  updatedAt: Date;
}

const counters = () => mongoDb().collection<CounterDoc>("counters");
const noStore = { "Cache-Control": "no-store" };

/** Current count (no increment). `count: null` when no database is configured. */
export async function GET() {
  await connection();
  if (!process.env.MONGODB_URI) return Response.json({ count: null }, { headers: noStore });
  try {
    const doc = await counters().findOne({ _id: visitKey() });
    return Response.json({ count: doc?.count ?? 0 }, { headers: noStore });
  } catch (error) {
    console.error("visits GET failed", error);
    return Response.json({ count: null }, { status: 500, headers: noStore });
  }
}

/** Count one visit (the page calls this once per browser session) and return the new total. */
export async function POST(request: Request) {
  await connection();
  if (!process.env.MONGODB_URI) return Response.json({ count: null }, { headers: noStore });
  if (!isSameOrigin(request.headers.get("origin"), request.headers.get("host"))) {
    return Response.json({ error: "Not allowed" }, { status: 403, headers: noStore });
  }
  try {
    const doc = await counters().findOneAndUpdate(
      { _id: visitKey() },
      { $inc: { count: 1 }, $set: { updatedAt: new Date() } },
      { upsert: true, returnDocument: "after" },
    );
    return Response.json({ count: doc?.count ?? null }, { headers: noStore });
  } catch (error) {
    console.error("visits POST failed", error);
    return Response.json({ count: null }, { status: 500, headers: noStore });
  }
}

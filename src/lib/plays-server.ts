import { io } from "next/cache";
import { mongoDb } from "@/lib/db";
import { playsKey } from "@/lib/plays";

export interface PlaysDoc {
  _id: string;
  counts: Record<string, number>;
  updatedAt: Date;
}

export const playsCollection = () => mongoDb().collection<PlaysDoc>("counters");

/** Play counts by game slug. Empty without a database, or if it doesn't answer within 2 seconds. */
export async function playCounts(): Promise<Record<string, number>> {
  if (!process.env.MONGODB_URI) return {};
  // Fresh counts on every visit: not part of the prerendered page.
  await io();
  try {
    const doc = await Promise.race([
      playsCollection().findOne({ _id: playsKey() }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000)),
    ]);
    return doc?.counts ?? {};
  } catch (error) {
    console.error("play counts failed", error);
    return {};
  }
}

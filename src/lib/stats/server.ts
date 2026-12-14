import type { Collection } from "mongodb";
import { mongoDb } from "@/lib/db";
import type { GameRecord } from "./types";

interface GameDoc extends GameRecord {
  userId: string;
  savedAt: Date;
}

let indexesReady: Promise<unknown> | null = null;

function games(): Collection<GameDoc> {
  const collection = mongoDb().collection<GameDoc>("games");
  indexesReady ??= Promise.all([
    collection.createIndex({ userId: 1, id: 1 }, { unique: true }),
    collection.createIndex({ userId: 1, playedAt: -1 }),
  ]).catch((error) => {
    indexesReady = null;
    throw error;
  });
  return collection;
}

/** Save records for a user. Idempotent: a record id already saved is skipped. */
export async function saveGameRecords(userId: string, records: GameRecord[]): Promise<number> {
  if (records.length === 0) return 0;
  const collection = games();
  await indexesReady;
  const now = new Date();
  const result = await collection.bulkWrite(
    records.map((record) => ({
      updateOne: {
        filter: { userId, id: record.id },
        update: { $setOnInsert: { ...record, userId, savedAt: now } },
        upsert: true,
      },
    })),
    { ordered: false },
  );
  return result.upsertedCount;
}

/** Newest first. */
export async function listGameRecords(userId: string, limit = 500): Promise<GameRecord[]> {
  const docs = await games()
    .find({ userId }, { projection: { _id: 0, userId: 0, savedAt: 0 } })
    .sort({ playedAt: -1 })
    .limit(limit)
    .toArray();
  return docs as GameRecord[];
}

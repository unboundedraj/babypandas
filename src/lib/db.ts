import { MongoClient, type Db } from "mongodb";

const globalForMongo = globalThis as unknown as { __bpMongo?: MongoClient };

/**
 * One MongoClient per server process (reused across hot reloads and
 * serverless invocations). It connects lazily on the first query.
 */
export function mongoClient(): MongoClient {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set");
  globalForMongo.__bpMongo ??= new MongoClient(uri, { appName: "babypandas", serverSelectionTimeoutMS: 10_000 });
  return globalForMongo.__bpMongo;
}

/** The database named in MONGODB_URI (defaults to "babypandas"). */
export function mongoDb(): Db {
  const client = mongoClient();
  return client.db(new URL(process.env.MONGODB_URI!.replace(/^mongodb(\+srv)?:/, "http:")).pathname.slice(1) || "babypandas");
}

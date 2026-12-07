import { type Db, type Document, MongoClient } from "mongodb";

const MONGODB_DB = Deno.env.get("MONGODB_DB") || "fresh_auth_app";

let client: MongoClient | null = null;
// The promise, not the client, is cached so concurrent first requests share
// one connection attempt instead of each opening their own.
let connecting: Promise<Db> | null = null;

function requireUri(): string {
  const uri = Deno.env.get("MONGODB_URI");
  if (!uri) {
    throw new Error(
      "MONGODB_URI is not set. Add it to .env locally or to the host's environment.",
    );
  }
  return uri;
}

async function connect(): Promise<Db> {
  const newClient = new MongoClient(requireUri());
  try {
    await newClient.connect();
  } catch (error) {
    console.error("❌ MongoDB connection error:", error);
    await newClient.close().catch(() => {});
    throw error;
  }
  client = newClient;
  registerShutdown();
  console.log("✅ Connected to MongoDB");
  return newClient.db(MONGODB_DB);
}

export function getDatabase(): Promise<Db> {
  if (!connecting) {
    // Clear the cache on failure so the next request retries.
    connecting = connect().catch((error) => {
      connecting = null;
      throw error;
    });
  }
  return connecting;
}

export async function getCollection<T extends Document>(name: string) {
  const db = await getDatabase();
  return db.collection<T>(name);
}

export async function closeDatabase() {
  const current = client;
  client = null;
  connecting = null;
  if (current) {
    await current.close();
    console.log("🔌 Disconnected from MongoDB");
  }
}

let shutdownRegistered = false;

/**
 * Closes the pool when Docker or Cloud Run stops the container. Registered
 * only after connecting, so tests that never touch the DB add no listeners.
 */
function registerShutdown() {
  if (shutdownRegistered || Deno.build.os === "windows") return;
  shutdownRegistered = true;
  const shutdown = async () => {
    await closeDatabase();
    Deno.exit(0);
  };
  Deno.addSignalListener("SIGTERM", shutdown);
  Deno.addSignalListener("SIGINT", shutdown);
}

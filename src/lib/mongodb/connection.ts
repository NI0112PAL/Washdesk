import mongoose from "mongoose";

interface Cached {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

const g = globalThis as unknown as { mongooseCache?: Cached };
const cached: Cached = g.mongooseCache ?? { conn: null, promise: null };
g.mongooseCache = cached;

export async function connectDB(): Promise<typeof mongoose> {
  if (cached.conn) return cached.conn;
  // Checked here, not at import, so the app still builds (in demo mode) before the variable is set.
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("Please define the MONGODB_URI environment variable in .env.local");
  if (!cached.promise) {
    cached.promise = mongoose.connect(uri).catch((e: unknown) => {
      cached.promise = null;
      throw e;
    });
  }
  cached.conn = await cached.promise;
  return cached.conn;
}

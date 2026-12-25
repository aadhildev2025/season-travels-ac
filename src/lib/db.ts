import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/season_travels';
const LOCAL_FALLBACK_URI = 'mongodb://127.0.0.1:27017/season_travels';

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var mongooseCache: MongooseCache | undefined;
}

let cached: MongooseCache = global.mongooseCache || { conn: null, promise: null };

if (!global.mongooseCache) {
  global.mongooseCache = cached;
}

export async function connectToDatabase(): Promise<typeof mongoose> {
  const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/season_travels';
  const LOCAL_FALLBACK_URI = 'mongodb://127.0.0.1:27017/season_travels';

  if (cached.conn && cached.conn.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    const opts = {
      bufferCommands: false,
      serverSelectionTimeoutMS: 4000,
      maxPoolSize: 10,
      minPoolSize: 1,
      maxIdleTimeMS: 30000,
      family: 4, // Force IPv4 to eliminate DNS lookup delays
    };

    cached.promise = mongoose.connect(MONGODB_URI, opts).then((m) => {
      return m;
    }).catch(async (err) => {
      console.warn('Primary MongoDB connection failed:', err.message);
      if (!process.env.VERCEL && MONGODB_URI !== LOCAL_FALLBACK_URI) {
        try {
          return await mongoose.connect(LOCAL_FALLBACK_URI, {
            bufferCommands: false,
            serverSelectionTimeoutMS: 2500,
            maxPoolSize: 10,
            family: 4,
          });
        } catch {
          cached.promise = null;
          throw err;
        }
      }
      cached.promise = null;
      throw err;
    });
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    throw e;
  }

  return cached.conn;
}

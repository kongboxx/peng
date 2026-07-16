import mongoose from "mongoose";

/**
 * Cached Mongoose connection.
 *
 * Next.js dev (Turbopack) hot-reloads โมดูลบ่อย → ถ้าไม่ cache ไว้บน global
 * จะเปิด connection ใหม่ทุกครั้งจน pool ล้น. เก็บ promise ไว้บน globalThis
 * ให้ reuse ข้าม reload (ดู architecture §6.1 / ข้อเสนอแนะ §13).
 *
 * หมายเหตุ: โมดูลนี้ไม่ใส่ `import "server-only"` เพราะเป็น dual-use —
 * ถูก import ทั้งจาก server runtime และ CLI scripts (seed/migrate/health-check).
 * การกันไม่ให้ client import อาศัย boundary `src/server/` + ข้อเท็จจริงที่ว่า
 * mongoose ใช้ node core (bundle ลง browser ไม่ได้อยู่แล้ว).
 */
const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  throw new Error("MONGODB_URI ยังไม่ได้ตั้งค่า (ดู .env.example)");
}

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

const globalForMongoose = globalThis as typeof globalThis & {
  _mongooseCache?: MongooseCache;
};

const cached: MongooseCache = globalForMongoose._mongooseCache ?? {
  conn: null,
  promise: null,
};
globalForMongoose._mongooseCache = cached;

export async function connectDB(): Promise<typeof mongoose> {
  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    cached.promise = mongoose.connect(MONGODB_URI!, {
      dbName: process.env.MONGODB_DB ?? "peng",
      // ปิด buffering → ถ้ายังไม่ต่อ DB ให้ query fail ทันที (ไม่ค้างเงียบ ๆ)
      bufferCommands: false,
    });
  }

  try {
    cached.conn = await cached.promise;
  } catch (err) {
    // reset promise เพื่อให้ครั้งถัดไปลองต่อใหม่ได้ (ไม่ค้างที่ promise ที่ reject)
    cached.promise = null;
    throw err;
  }

  return cached.conn;
}

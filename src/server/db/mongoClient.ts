import { MongoClient } from "mongodb";

/**
 * MongoClient promise สำหรับ @auth/mongodb-adapter (M1).
 *
 * Auth.js adapter ต้องการ MongoClient (ไม่ใช่ Mongoose) เพื่อสร้าง
 * accounts / sessions / verification_tokens. เก็บ promise บน global
 * ด้วยเหตุผลเดียวกับ connect.ts — กัน hot-reload เปิด client ซ้ำ.
 *
 * ใช้ URI/DB เดียวกับ Mongoose เพื่อให้ทุก collection อยู่ฐานเดียวกัน.
 */
const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  throw new Error("MONGODB_URI ยังไม่ได้ตั้งค่า (ดู .env.example)");
}

const globalForMongo = globalThis as typeof globalThis & {
  _mongoClientPromise?: Promise<MongoClient>;
};

const clientPromise: Promise<MongoClient> =
  globalForMongo._mongoClientPromise ?? new MongoClient(MONGODB_URI).connect();

if (process.env.NODE_ENV !== "production") {
  globalForMongo._mongoClientPromise = clientPromise;
}

export default clientPromise;

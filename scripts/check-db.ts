/**
 * Health-check: ยืนยันว่าเชื่อม MongoDB (replica set) ได้
 * รัน: npm run check:db   (ต้อง `docker compose up -d` ก่อน)
 */
import { connectDB } from "../src/server/db/connect";
import mongoose from "mongoose";

async function main() {
  const conn = await connectDB();
  const admin = conn.connection.db!.admin();
  const info = await admin.command({ hello: 1 });

  console.log("✅ เชื่อม MongoDB สำเร็จ");
  console.log("   db      :", conn.connection.name);
  console.log("   replSet :", info.setName ?? "(ไม่ใช่ replica set)");
  console.log("   isWritablePrimary:", info.isWritablePrimary ?? info.ismaster);

  if (!info.setName) {
    console.warn(
      "⚠️  ยังไม่ใช่ replica set — transaction จะใช้ไม่ได้ (ตรวจ docker-compose)",
    );
  }

  await mongoose.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ เชื่อม MongoDB ไม่สำเร็จ:", err.message);
  process.exit(1);
});

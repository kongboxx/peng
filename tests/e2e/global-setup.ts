import { execSync } from "node:child_process";

/**
 * Seed ข้อมูลทดสอบก่อนรัน e2e (demo@peng.local / password123 + project PENG).
 * ใช้ script เดิม (idempotent) — ต้องมี Docker Mongo ขึ้นแล้ว.
 */
export default function globalSetup() {
  try {
    execSync("npm run seed", { stdio: "inherit" });
  } catch (err) {
    throw new Error(
      "seed ล้มเหลว — ตรวจว่า `docker compose up -d` แล้วหรือยัง\n" +
        String(err),
    );
  }
}

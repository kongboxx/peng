/**
 * Seed ข้อมูลตั้งต้นให้ dev เริ่มใช้ได้ทันที (spec D3).
 * รัน: npm run seed   (ต้อง `docker compose up -d` ก่อน)
 *
 * สร้าง (idempotent): demo user + default org + project "PENG"
 * พร้อม default workflow (To Do/In Progress/Done) + issue types.
 */
import mongoose from "mongoose";

import { connectDB } from "@/server/db/connect";
import { User, Project } from "@/server/models";
import { registerUser } from "@/server/services/auth.service";
import { createProject } from "@/server/services/project.service";
import { isAppError } from "@/server/errors/AppError";

const DEMO = {
  name: "Demo User",
  email: "demo@peng.local",
  password: "password123",
};

const PROJECT = {
  key: "PENG",
  name: "แพลนเอง (ตัวอย่าง)",
  description: "โปรเจกต์ตัวอย่างที่สร้างจาก seed",
};

async function main() {
  await connectDB();

  // 1) demo user + default org
  try {
    await registerUser(DEMO);
    console.log("✓ สร้าง demo user");
  } catch (err) {
    if (isAppError(err) && err.code === "CONFLICT") {
      console.log("• demo user มีอยู่แล้ว");
    } else {
      throw err;
    }
  }

  const user = await User.findOne({ email: DEMO.email }).lean();
  if (!user?.defaultOrgId) {
    throw new Error("demo user ไม่มี defaultOrgId");
  }

  // 2) demo project (idempotent ตาม key)
  const existing = await Project.findOne({ key: PROJECT.key }).lean();
  if (existing) {
    console.log(`• project ${PROJECT.key} มีอยู่แล้ว`);
  } else {
    const p = await createProject(PROJECT, {
      userId: user._id.toString(),
      orgId: user.defaultOrgId.toString(),
      orgRole: "Admin",
    });
    console.log(
      `✓ สร้าง project ${p.key} — ${p.workflow.statuses.length} statuses, ${p.issueTypes.length} issue types`,
    );
  }

  console.log(
    "\n✅ seed เสร็จ — เข้าสู่ระบบด้วย demo@peng.local / password123",
  );
  await mongoose.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ seed ล้มเหลว:", err);
  process.exit(1);
});

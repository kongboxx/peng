/**
 * Reseed ข้อมูลตัวอย่างให้ PENG ดูสมจริง (แทนที่การ์ดขยะจาก e2e/test).
 * รัน: node --env-file=.env.local --import tsx scripts/seed-demo.ts
 *
 * ทำอะไร (idempotent — รันซ้ำได้):
 *  1) ลบ issue เดิมทั้งหมดใน PENG + related docs, รีเซ็ตตัวนับ key เป็น 0
 *  2) สร้าง backlog ตัวอย่างภาษาไทยผ่าน service จริง (createIssue)
 *  3) ย้ายบางงานไป In Progress / Done ให้บอร์ดกระจายทุกคอลัมน์
 */
import mongoose from "mongoose";

import { connectDB } from "@/server/db/connect";
import {
  Counter,
  Issue,
  IssueLink,
  StatusHistory,
  ActivityLog,
  Comment,
  Notification,
  Project,
  User,
} from "@/server/models";
import { createIssue } from "@/server/services/issue.service";
import { transitionIssue } from "@/server/services/transition.service";

const PROJECT_KEY = "PENG";
const DEMO_EMAIL = "demo@peng.local";

// ปีปัจจุบันของ demo (วันนี้ 2026-07-18) — ใส่วันบน Epic ให้ roadmap มีแท่ง
const d = (iso: string) => new Date(iso);

interface SeedIssue {
  ref: string; // label ภายในไว้อ้างเป็น parent
  type: string; // ชื่อ issue type
  summary: string;
  description?: string;
  priority?: "Highest" | "High" | "Medium" | "Low" | "Lowest";
  points?: number;
  parent?: string; // ref ของ Epic แม่
  status: "To Do" | "In Progress" | "Done";
  startDate?: Date;
  dueDate?: Date;
}

const SEED: SeedIssue[] = [
  {
    ref: "epic-auth",
    type: "Epic",
    summary: "ระบบล็อกอินและจัดการผู้ใช้",
    description: "งานหลักด้านการยืนยันตัวตน สมัครสมาชิก และจัดการสิทธิ์ผู้ใช้",
    priority: "High",
    status: "In Progress",
    startDate: d("2026-07-01"),
    dueDate: d("2026-08-15"),
  },
  {
    ref: "s1",
    type: "Story",
    summary: "ผู้ใช้สมัครสมาชิกด้วยอีเมลได้",
    description: "ฟอร์มสมัครสมาชิก + ยืนยันอีเมล + ตรวจรหัสผ่านซ้ำ",
    priority: "High",
    points: 5,
    parent: "epic-auth",
    status: "Done",
  },
  {
    ref: "s2",
    type: "Story",
    summary: "เข้าสู่ระบบและจำการเข้าสู่ระบบ",
    description: "ล็อกอินด้วยอีเมล/รหัสผ่าน + remember me 30 วัน",
    priority: "High",
    points: 3,
    parent: "epic-auth",
    status: "In Progress",
  },
  {
    ref: "t1",
    type: "Task",
    summary: "ออกแบบหน้าจอ login",
    description: "ทำ mockup + ปรับให้เข้ากับดีไซน์ระบบ",
    priority: "Medium",
    points: 2,
    parent: "epic-auth",
    status: "Done",
  },
  {
    ref: "t2",
    type: "Task",
    summary: "ตั้งค่า rate limit กันบรูตฟอร์ซ",
    description: "จำกัดจำนวนครั้งล็อกอินผิดต่อ IP ภายในหน้าต่างเวลา",
    priority: "Medium",
    points: 3,
    parent: "epic-auth",
    status: "To Do",
  },
  {
    ref: "b1",
    type: "Bug",
    summary: "รีเซ็ตรหัสผ่านส่งอีเมลซ้ำ 2 ฉบับ",
    description: "กดปุ่มเดียวแต่ผู้ใช้ได้รับอีเมลรีเซ็ต 2 ฉบับ",
    priority: "High",
    points: 1,
    parent: "epic-auth",
    status: "In Progress",
  },
  {
    ref: "s3",
    type: "Story",
    summary: "แดชบอร์ดสรุปงานของฉัน",
    description: "รวมงานที่ได้รับมอบหมาย + งานใกล้ครบกำหนดในหน้าเดียว",
    priority: "Medium",
    points: 8,
    status: "To Do",
  },
  {
    ref: "t3",
    type: "Task",
    summary: "เพิ่มการแจ้งเตือนแบบเรียลไทม์",
    description: "แจ้งเตือนเมื่อถูก mention หรือมีงานมอบหมายใหม่",
    priority: "Low",
    points: 5,
    status: "To Do",
  },
  {
    ref: "b2",
    type: "Bug",
    summary: "การ์ดบนบอร์ดกระพริบตอนลาก",
    description: "ลากการ์ดข้ามคอลัมน์แล้วเกิดอาการกระพริบสั้น ๆ",
    priority: "Medium",
    points: 2,
    status: "To Do",
  },
];

async function main() {
  await connectDB();

  const project = await Project.findOne({ key: PROJECT_KEY }).lean();
  if (!project)
    throw new Error(`ไม่พบโปรเจกต์ ${PROJECT_KEY} — รัน npm run seed ก่อน`);

  const demo = await User.findOne({ email: DEMO_EMAIL }).lean();
  if (!demo) throw new Error(`ไม่พบ demo user ${DEMO_EMAIL}`);
  const userId = demo._id.toString();

  const typeId = (name: string) => {
    const t = project.issueTypes.find((it) => it.name === name);
    if (!t) throw new Error(`ไม่พบ issue type "${name}"`);
    return t._id.toString();
  };
  const statusId = (name: string) => {
    const s = project.workflow.statuses.find((st) => st.name === name);
    if (!s) throw new Error(`ไม่พบสถานะ "${name}"`);
    return s._id.toString();
  };

  // 1) ลบ issue เดิม + related + รีเซ็ตตัวนับ
  const old = await Issue.find({ projectId: project._id }).select("_id").lean();
  const oldIds = old.map((i) => i._id);
  if (oldIds.length > 0) {
    await Promise.all([
      Issue.deleteMany({ _id: { $in: oldIds } }),
      StatusHistory.deleteMany({ issueId: { $in: oldIds } }),
      ActivityLog.deleteMany({ issueId: { $in: oldIds } }),
      Comment.deleteMany({ issueId: { $in: oldIds } }),
      Notification.deleteMany({ issueId: { $in: oldIds } }),
      IssueLink.deleteMany({
        $or: [{ sourceId: { $in: oldIds } }, { targetId: { $in: oldIds } }],
      }),
    ]);
  }
  await Counter.findByIdAndUpdate(PROJECT_KEY, { seq: 0 }, { upsert: true });
  console.log(`✓ ล้าง issue เดิม ${oldIds.length} รายการ + รีเซ็ตตัวนับ`);

  // 2) สร้าง issue ตามลำดับ (Epic ก่อน เพื่อให้ลูกอ้าง parent ได้)
  const idByRef = new Map<string, { id: string; key: string }>();
  for (const s of SEED) {
    const issue = await createIssue(
      PROJECT_KEY,
      {
        typeId: typeId(s.type),
        summary: s.summary,
        description: s.description,
        priority: s.priority,
        storyPoints: s.points ?? null,
        parentId: s.parent ? idByRef.get(s.parent)?.id : undefined,
        assigneeId: userId,
      },
      userId,
    );
    idByRef.set(s.ref, { id: issue._id.toString(), key: issue.key });
    // createIssue ไม่รับ startDate/dueDate — เซ็ตตรงให้ roadmap มีช่วงเวลา
    if (s.startDate || s.dueDate) {
      await Issue.updateOne(
        { _id: issue._id },
        { startDate: s.startDate ?? null, dueDate: s.dueDate ?? null },
      );
    }
    console.log(`  + ${issue.key} ${s.type} — ${s.summary}`);
  }

  // 3) ย้ายสถานะให้กระจายทุกคอลัมน์
  let moved = 0;
  for (const s of SEED) {
    if (s.status === "To Do") continue; // initial อยู่ To Do แล้ว
    const created = idByRef.get(s.ref)!;
    await transitionIssue(created.key, statusId(s.status), userId);
    moved++;
  }
  console.log(`✓ สร้าง ${SEED.length} งาน + ย้ายสถานะ ${moved} งาน`);
  console.log("\n✅ reseed demo เสร็จ — เปิดบอร์ด PENG ดูได้เลย");
}

main()
  .catch((err) => {
    console.error("❌", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

/**
 * Seed ข้อมูลสมจริงให้โปรเจกต์ PENG — ใช้เดโม/ดูหน้าตาแอปตอนมีงานจริง ๆ
 * รัน: node --env-file=.env.local --import tsx scripts/seed-peng.ts
 *
 * ทำอะไร (idempotent — รันซ้ำได้ ล้างของเดิมก่อนเสมอ):
 *  1) ลบงาน/sprint/คอมเมนต์/ประวัติของ PENG ทิ้ง แล้วรีเซ็ตเลขรัน key กลับเป็น PENG-1
 *  2) สร้าง 3 epic + งานย่อยรวม ~26 ใบ กระจายชนิด/ความสำคัญ/ผู้รับผิดชอบ
 *  3) สร้าง 3 sprint: รอบที่ปิดแล้ว (มี velocity), รอบที่กำลังทำ (มี burndown), รอบถัดไป
 *  4) ย้อนวันที่ประวัติสถานะ เพื่อให้กราฟ burndown/velocity มีเส้นจริงไม่ใช่เส้นตรงแบน
 *
 * ⚠️ ลบข้อมูล PENG เดิมทั้งหมด — ใช้กับ dev DB เท่านั้น
 */
import mongoose from "mongoose";

import { connectDB } from "@/server/db/connect";
import {
  ActivityLog,
  Comment,
  Counter,
  Issue,
  IssueLink,
  Notification,
  Project,
  Sprint,
  StatusHistory,
  User,
} from "@/server/models";
import { createIssue } from "@/server/services/issue.service";
import { transitionIssue } from "@/server/services/transition.service";
import {
  completeSprint,
  createSprint,
  startSprint,
} from "@/server/services/sprint.service";

const PROJECT_KEY = "PENG";
const ADMIN_EMAIL = "demo@peng.local";
const MANAGER_EMAIL = "newbie@peng.local";

/** วันนี้เที่ยงคืน UTC — ใช้เป็นจุดอ้างอิงของทุกวันที่ในสคริปต์ */
const TODAY = new Date(
  Date.UTC(
    new Date().getUTCFullYear(),
    new Date().getUTCMonth(),
    new Date().getUTCDate(),
  ),
);
const day = (offset: number) =>
  new Date(TODAY.getTime() + offset * 24 * 60 * 60 * 1000);

type Who = "admin" | "manager" | null;

interface SeedIssue {
  ref: string;
  type: "Epic" | "Story" | "Task" | "Bug";
  summary: string;
  description?: string;
  priority: "Highest" | "High" | "Medium" | "Low";
  points?: number;
  parent?: string;
  assignee: Who;
  status: "To Do" | "In Progress" | "Done";
  /** อยู่ sprint ไหน — ไม่ระบุ = ค้างใน backlog */
  sprint?: "closed" | "active" | "next";
  /** งานที่ Done: เสร็จเมื่อกี่วันก่อน (ไว้ย้อนวันประวัติให้ burndown เป็นขั้นบันได) */
  doneDaysAgo?: number;
}

const ISSUES: SeedIssue[] = [
  // ── Epic 1: ล็อกอิน (ทำเสร็จไปแล้วใน sprint ที่ปิด) ────────────────────
  {
    ref: "e-auth",
    type: "Epic",
    summary: "ระบบล็อกอินและจัดการผู้ใช้",
    description: "สมัคร เข้าสู่ระบบ ลืมรหัสผ่าน และเชิญเพื่อนร่วมทีม",
    priority: "High",
    assignee: "admin",
    status: "Done",
    doneDaysAgo: 20,
  },
  {
    ref: "s-register",
    type: "Story",
    summary: "ผู้ใช้สมัครสมาชิกด้วยอีเมลได้",
    description:
      "กรอกชื่อ/อีเมล/รหัสผ่าน ระบบตรวจอีเมลซ้ำ และพาเข้าหน้าโปรเจกต์ทันทีหลังสมัคร",
    priority: "High",
    points: 5,
    parent: "e-auth",
    assignee: "admin",
    status: "Done",
    sprint: "closed",
    doneDaysAgo: 30,
  },
  {
    ref: "s-login",
    type: "Story",
    summary: "เข้าสู่ระบบและจำการเข้าสู่ระบบไว้",
    description: "ล็อกอินด้วยอีเมล + รหัสผ่าน มีตัวเลือกจำฉันไว้ 30 วัน",
    priority: "High",
    points: 3,
    parent: "e-auth",
    assignee: "admin",
    status: "Done",
    sprint: "closed",
    doneDaysAgo: 28,
  },
  {
    ref: "t-login-ui",
    type: "Task",
    summary: "ออกแบบหน้าจอเข้าสู่ระบบ",
    description: "หน้า login/สมัครสมาชิกให้ดูสะอาด ใช้ได้ดีบนมือถือ",
    priority: "Medium",
    points: 2,
    parent: "e-auth",
    assignee: "manager",
    status: "Done",
    sprint: "closed",
    doneDaysAgo: 31,
  },
  {
    ref: "s-invite",
    type: "Story",
    summary: "เชิญเพื่อนร่วมทีมเข้าโปรเจกต์ด้วยลิงก์",
    description:
      "ส่งคำเชิญทางอีเมล ลิงก์หมดอายุใน 7 วัน รับเชิญแล้วเป็นสมาชิกทันที",
    priority: "High",
    points: 8,
    parent: "e-auth",
    assignee: "admin",
    status: "Done",
    sprint: "closed",
    doneDaysAgo: 25,
  },
  {
    ref: "b-reset-mail",
    type: "Bug",
    summary: "อีเมลรีเซ็ตรหัสผ่านส่งซ้ำ 2 ฉบับ",
    description:
      "กดลืมรหัสผ่าน 1 ครั้งแต่ได้อีเมล 2 ฉบับ เดาว่า handler ถูกเรียกซ้ำ",
    priority: "High",
    points: 1,
    parent: "e-auth",
    assignee: "manager",
    status: "Done",
    sprint: "closed",
    doneDaysAgo: 27,
  },
  {
    ref: "t-rate-limit",
    type: "Task",
    summary: "ตั้งค่า rate limit กันบรูตฟอร์ซหน้าล็อกอิน",
    description: "จำกัด 5 ครั้ง/นาที ต่อ IP แล้วให้รอ 15 นาที",
    priority: "Medium",
    points: 3,
    parent: "e-auth",
    assignee: null,
    status: "To Do",
    // รับปากไว้ใน Sprint 1 แต่ทำไม่ทัน → ตอนปิดรอบเด้งกลับ backlog เอง
    sprint: "closed",
  },

  // ── Epic 2: บอร์ดและการจัดการงาน (รอบที่กำลังทำ) ──────────────────────
  {
    ref: "e-board",
    type: "Epic",
    summary: "บอร์ดและการจัดการงาน",
    description: "บอร์ดคัมบัง ลากจัดลำดับ backlog และวางแผน sprint",
    priority: "Highest",
    assignee: "admin",
    status: "In Progress",
  },
  {
    ref: "s-drag",
    type: "Story",
    summary: "ลากการ์ดข้ามคอลัมน์บนบอร์ดได้",
    description:
      "ลากแล้วสถานะเปลี่ยนทันที ถ้าเซิร์ฟเวอร์ปฏิเสธให้เด้งกลับที่เดิม",
    priority: "Highest",
    points: 8,
    parent: "e-board",
    assignee: "admin",
    status: "Done",
    sprint: "active",
    doneDaysAgo: 4,
  },
  {
    ref: "s-backlog-rank",
    type: "Story",
    summary: "จัดลำดับงานใน backlog ด้วยการลาก",
    description: "ลากสลับลำดับและลากงานเข้า/ออก sprint ได้ในหน้าเดียว",
    priority: "High",
    points: 5,
    parent: "e-board",
    assignee: "manager",
    status: "Done",
    sprint: "active",
    doneDaysAgo: 3,
  },
  {
    ref: "s-sprint-form",
    type: "Story",
    summary: "สร้างและแก้ไข sprint พร้อมกำหนดช่วงวัน",
    description: "ตั้งชื่อ เป้าหมาย วันเริ่ม-วันจบ และแก้ทีหลังได้ก่อนปิดรอบ",
    priority: "High",
    points: 5,
    parent: "e-board",
    assignee: "admin",
    status: "Done",
    sprint: "active",
    doneDaysAgo: 1,
  },
  {
    ref: "s-detail",
    type: "Story",
    summary: "เปิดรายละเอียดงานเป็นแผงเลื่อนทับบอร์ด",
    description:
      "คลิกการ์ดแล้วเปิดแผงด้านขวา ปิดแล้วกลับมาที่เดิมโดยไม่โหลดหน้าใหม่",
    priority: "High",
    points: 8,
    parent: "e-board",
    assignee: "manager",
    status: "In Progress",
    sprint: "active",
  },
  {
    ref: "t-keyboard",
    type: "Task",
    summary: "คีย์ลัดสร้างงานด้วยปุ่ม c",
    description:
      "กด c ที่หน้าไหนก็ได้เพื่อเปิดกล่องสร้างงาน ยกเว้นตอนโฟกัสช่องกรอก",
    priority: "Low",
    points: 2,
    parent: "e-board",
    assignee: "admin",
    status: "In Progress",
    sprint: "active",
  },
  {
    ref: "b-card-flicker",
    type: "Bug",
    summary: "การ์ดกระพริบตอนลากบนบอร์ด",
    description: "ระหว่างลาก การ์ดวาดซ้ำทุกเฟรม ทำให้เห็นภาพกระตุกบนเครื่องช้า",
    priority: "Medium",
    points: 2,
    parent: "e-board",
    assignee: "manager",
    status: "In Progress",
    sprint: "active",
  },
  {
    ref: "b-sprint-stale",
    type: "Bug",
    summary: "กดเริ่ม sprint แล้วหน้าจอไม่อัปเดต",
    description:
      "เซิร์ฟเวอร์บันทึกสำเร็จแต่หน้า backlog ยังแสดงสถานะเดิมจนกว่าจะรีเฟรช",
    priority: "Highest",
    points: 3,
    parent: "e-board",
    assignee: "admin",
    status: "To Do",
    sprint: "active",
  },
  {
    ref: "t-bulk",
    type: "Task",
    summary: "เลือกหลายงานพร้อมกันเพื่อย้าย sprint",
    description: "ติ๊กหลายใบใน backlog แล้วย้ายเข้ารอบเดียวกันในคลิกเดียว",
    priority: "Medium",
    points: 5,
    parent: "e-board",
    assignee: null,
    status: "To Do",
    sprint: "next",
  },
  {
    ref: "s-subtask",
    type: "Story",
    summary: "แตกงานย่อยใต้งานหลัก",
    description: "เพิ่ม subtask พร้อมแถบความคืบหน้าบนงานแม่",
    priority: "Medium",
    points: 5,
    parent: "e-board",
    assignee: null,
    status: "To Do",
    sprint: "next",
  },
  {
    ref: "s-filter",
    type: "Story",
    summary: "กรองงานบนบอร์ดตามผู้รับผิดชอบและป้ายกำกับ",
    description: "แถบกรองด้านบนบอร์ด จำค่าที่เลือกไว้ต่อผู้ใช้",
    priority: "Medium",
    points: 5,
    parent: "e-board",
    assignee: null,
    status: "To Do",
    sprint: "next",
  },
  {
    ref: "b-mobile-board",
    type: "Bug",
    summary: "บอร์ดเลื่อนแนวนอนไม่ได้บนมือถือ",
    description: "คอลัมน์ที่ 3 ถูกตัดขอบจอ ปัดแล้วไม่ขยับ",
    priority: "High",
    points: 3,
    parent: "e-board",
    assignee: null,
    status: "To Do",
  },

  // ── Epic 3: รายงาน (ยังไม่เริ่ม) ──────────────────────────────────────
  {
    ref: "e-report",
    type: "Epic",
    summary: "รายงานและแดชบอร์ด",
    description: "burndown, velocity และสรุปงานของฉัน",
    priority: "Medium",
    assignee: null,
    status: "To Do",
  },
  {
    ref: "s-burndown",
    type: "Story",
    summary: "กราฟ burndown ของ sprint ที่กำลังทำ",
    description: "เทียบงานคงเหลือจริงกับเส้นอุดมคติรายวัน",
    priority: "Medium",
    points: 8,
    parent: "e-report",
    assignee: "admin",
    status: "In Progress",
    sprint: "active",
  },
  {
    ref: "s-velocity",
    type: "Story",
    summary: "กราฟ velocity ย้อนหลังราย sprint",
    description: "เทียบ point ที่รับปากกับที่ทำเสร็จจริงของแต่ละรอบที่ปิดแล้ว",
    priority: "Medium",
    points: 5,
    parent: "e-report",
    assignee: null,
    status: "To Do",
    sprint: "next",
  },
  {
    ref: "s-my-work",
    type: "Story",
    summary: "แดชบอร์ดสรุปงานของฉัน",
    description: "รวมงานที่ได้รับมอบหมาย เรียงตามกำหนดส่งและความสำคัญ",
    priority: "Medium",
    points: 8,
    parent: "e-report",
    assignee: null,
    status: "To Do",
  },
  {
    ref: "t-export",
    type: "Task",
    summary: "ส่งออกรายงานเป็นไฟล์ CSV",
    priority: "Low",
    points: 3,
    parent: "e-report",
    assignee: null,
    status: "To Do",
  },

  // ── งานทั่วไปที่ค้าง backlog ────────────────────────────────────────
  {
    ref: "t-notify",
    type: "Task",
    summary: "แจ้งเตือนแบบเรียลไทม์เมื่อถูกมอบหมายงาน",
    description: "กระดิ่งบนแถบบน + นับจำนวนที่ยังไม่อ่าน",
    priority: "Low",
    points: 5,
    assignee: null,
    status: "To Do",
  },
  {
    ref: "t-dark",
    type: "Task",
    summary: "โหมดมืด",
    description: "สลับสว่าง/มืดตามเครื่อง และจำค่าที่ผู้ใช้เลือกเอง",
    priority: "Low",
    points: 3,
    assignee: null,
    status: "To Do",
  },
  {
    ref: "b-thai-search",
    type: "Bug",
    summary: "ค้นหาภาษาไทยไม่เจอเมื่อพิมพ์ไม่ครบคำ",
    description: "พิมพ์ 'ล็อก' ไม่เจองานที่ชื่อ 'ระบบล็อกอิน'",
    priority: "Medium",
    points: 3,
    assignee: null,
    status: "To Do",
  },
];

/** คอมเมนต์ตัวอย่างใต้บางงาน (ref → ข้อความ + คนพูด + กี่วันก่อน) */
const COMMENTS: {
  ref: string;
  who: Exclude<Who, null>;
  body: string;
  daysAgo: number;
}[] = [
  {
    ref: "s-detail",
    who: "admin",
    body: "ทำแผงเลื่อนเสร็จแล้วแต่ปุ่มย้อนกลับของเบราว์เซอร์ยังปิดแผงไม่ได้ กำลังแก้ต่อ",
    daysAgo: 2,
  },
  {
    ref: "s-detail",
    who: "manager",
    body: "เทสบนมือถือแล้ว แผงกินพื้นที่เต็มจอเลย อยากให้เหลือขอบด้านซ้ายนิดนึงให้กดปิดง่าย",
    daysAgo: 1,
  },
  {
    ref: "b-sprint-stale",
    who: "manager",
    body: "เจอซ้ำได้ทุกครั้ง กดเริ่ม sprint แล้วต้อง F5 ถึงจะเห็นสถานะใหม่",
    daysAgo: 3,
  },
  {
    ref: "b-sprint-stale",
    who: "admin",
    body: "น่าจะเป็นเพราะ state ฝั่ง client ไม่ sync กับข้อมูลชุดใหม่ที่เซิร์ฟเวอร์ส่งมา ขอดูให้รอบนี้",
    daysAgo: 2,
  },
  {
    ref: "b-card-flicker",
    who: "admin",
    body: "เกิดเฉพาะตอนลากข้ามคอลัมน์ที่มีการ์ดเยอะกว่า 20 ใบ",
    daysAgo: 2,
  },
  {
    ref: "s-burndown",
    who: "admin",
    body: "ต้องรอ sprint มีวันเริ่ม-วันจบก่อน ไม่งั้นกราฟไม่มีแกนเวลาให้วาด",
    daysAgo: 4,
  },
];

/** ล้างข้อมูลงานทั้งหมดของ PENG (เก็บตัวโปรเจกต์/บอร์ด/สมาชิกไว้) */
async function wipe(projectId: mongoose.Types.ObjectId) {
  const issueIds = (await Issue.find({ projectId }).select("_id").lean()).map(
    (i) => i._id,
  );

  const [issues, sprints, comments, history, activity] = await Promise.all([
    Issue.deleteMany({ projectId }),
    Sprint.deleteMany({ projectId }),
    Comment.deleteMany({ projectId }),
    StatusHistory.deleteMany({ projectId }),
    ActivityLog.deleteMany({ issueId: { $in: issueIds } }),
    Notification.deleteMany({ issueId: { $in: issueIds } }),
    IssueLink.deleteMany({
      $or: [{ sourceId: { $in: issueIds } }, { targetId: { $in: issueIds } }],
    }),
  ]);
  await Counter.updateOne({ _id: PROJECT_KEY }, { $set: { seq: 0 } });

  console.log(
    `  🗑️  ลบงาน ${issues.deletedCount} · sprint ${sprints.deletedCount} · คอมเมนต์ ${comments.deletedCount} · ประวัติ ${history.deletedCount} · log ${activity.deletedCount}`,
  );
}

async function main() {
  await connectDB();

  const project = await Project.findOne({ key: PROJECT_KEY }).lean();
  if (!project)
    throw new Error(`ไม่พบโปรเจกต์ ${PROJECT_KEY} — รัน npm run seed ก่อน`);

  const [admin, manager] = await Promise.all([
    User.findOne({ email: ADMIN_EMAIL }).select("_id").lean(),
    User.findOne({ email: MANAGER_EMAIL }).select("_id").lean(),
  ]);
  if (!admin) throw new Error(`ไม่พบผู้ใช้ ${ADMIN_EMAIL}`);
  if (!manager) throw new Error(`ไม่พบผู้ใช้ ${MANAGER_EMAIL}`);
  const uid = {
    admin: admin._id.toString(),
    manager: manager._id.toString(),
  };

  const typeId = (name: string) => {
    const t = project.issueTypes.find((it) => it.name === name);
    if (!t) throw new Error(`ไม่พบชนิดงาน "${name}"`);
    return t._id.toString();
  };
  const statusId = (name: string) => {
    const s = project.workflow.statuses.find((st) => st.name === name);
    if (!s) throw new Error(`ไม่พบสถานะ "${name}"`);
    return s._id.toString();
  };

  console.log(`ล้างข้อมูลเดิมของ ${PROJECT_KEY}:`);
  await wipe(project._id);

  // 1) สร้างงาน (epic ก่อน เพื่อให้ลูกอ้าง parent ได้)
  console.log("\nสร้างงาน:");
  const created = new Map<string, { id: string; key: string }>();
  for (const s of ISSUES) {
    const issue = await createIssue(
      PROJECT_KEY,
      {
        typeId: typeId(s.type),
        summary: s.summary,
        description: s.description,
        priority: s.priority,
        storyPoints: s.points ?? null,
        parentId: s.parent ? created.get(s.parent)!.id : undefined,
        assigneeId: s.assignee ? uid[s.assignee] : null,
      },
      uid.admin,
    );
    created.set(s.ref, { id: issue._id.toString(), key: issue.key });
  }
  console.log(
    `  ✅ ${ISSUES.length} ใบ (${created.get("e-auth")!.key} → ${created.get("b-thai-search")!.key})`,
  );

  const idsOf = (sprintTag: SeedIssue["sprint"]) =>
    ISSUES.filter((s) => s.sprint === sprintTag).map(
      (s) => new mongoose.Types.ObjectId(created.get(s.ref)!.id),
    );

  // 2) sprint ที่ปิดแล้ว — ใส่งาน → เริ่ม → ย้ายเป็น Done → ปิด (ได้ snapshot velocity จริง)
  console.log("\nสร้าง sprint:");
  const closed = await createSprint(
    PROJECT_KEY,
    {
      name: "Sprint 1",
      goal: "ผู้ใช้สมัคร เข้าสู่ระบบ และชวนเพื่อนร่วมทีมได้",
      startDate: day(-33).toISOString(),
      endDate: day(-19).toISOString(),
    },
    uid.admin,
  );
  await Issue.updateMany(
    { _id: { $in: idsOf("closed") } },
    { $set: { sprintId: closed._id } },
  );
  await startSprint(closed._id.toString(), uid.admin);

  // 3) sprint ที่กำลังทำ
  const active = await createSprint(
    PROJECT_KEY,
    {
      name: "Sprint 2",
      goal: "บอร์ดลากวางได้ลื่น และวางแผน sprint ได้ครบวงจร",
      startDate: day(-5).toISOString(),
      endDate: day(9).toISOString(),
    },
    uid.admin,
  );
  await Issue.updateMany(
    { _id: { $in: idsOf("active") } },
    { $set: { sprintId: active._id } },
  );

  const next = await createSprint(
    PROJECT_KEY,
    {
      name: "Sprint 3",
      goal: "จัดการงานเป็นชุดและดูรายงานย้อนหลังได้",
      startDate: day(9).toISOString(),
      endDate: day(23).toISOString(),
    },
    uid.admin,
  );
  await Issue.updateMany(
    { _id: { $in: idsOf("next") } },
    { $set: { sprintId: next._id } },
  );

  // 4) ย้ายสถานะทุกใบที่ไม่ได้อยู่ To Do
  let moved = 0;
  for (const s of ISSUES) {
    if (s.status === "To Do") continue;
    await transitionIssue(
      created.get(s.ref)!.key,
      statusId(s.status),
      uid.admin,
    );
    moved++;
  }
  console.log(`  ✅ ย้ายสถานะ ${moved} ใบ`);

  // 5) ย้อนวันที่ทั้งหมด — ประวัติสถานะ (burndown เป็นขั้นบันได), วันเสร็จ (เสร็จล่าสุด)
  //    และวันสร้างงาน (ไม่งั้นทุกใบขึ้นว่าสร้างวันนี้พร้อมกันหมด ดูออกว่าเป็นข้อมูลปลอม)
  for (const s of ISSUES) {
    const id = new mongoose.Types.ObjectId(created.get(s.ref)!.id);

    // งานถูกตั้งไว้ก่อนรอบที่มันสังกัดจะเริ่มเสมอ
    const bornDaysAgo =
      s.sprint === "closed"
        ? 36
        : s.sprint === "active"
          ? 12
          : s.sprint === "next"
            ? 8
            : 16;
    const born = day(-bornDaysAgo);
    const set: Record<string, Date> = { createdAt: born, updatedAt: born };

    if (s.doneDaysAgo !== undefined) {
      const doneAt = day(-s.doneDaysAgo);
      set.resolvedAt = doneAt;
      set.updatedAt = doneAt;
      await StatusHistory.updateMany(
        { issueId: id },
        { $set: { changedAt: doneAt } },
      );
    }
    await Issue.collection.updateOne({ _id: id }, { $set: set });
  }

  // 6) ปิด Sprint 1 (งานค้างเด้งกลับ backlog + snapshot points) แล้วย้อนวันให้ตรงรอบ
  await completeSprint(
    closed._id.toString(),
    { moveUnfinishedTo: "backlog" },
    uid.admin,
  );
  await Sprint.updateOne(
    { _id: closed._id },
    {
      $set: {
        startDate: day(-33),
        endDate: day(-19),
        completedAt: day(-19),
      },
    },
  );
  await startSprint(active._id.toString(), uid.admin);
  await Sprint.updateOne(
    { _id: active._id },
    { $set: { startDate: day(-5), endDate: day(9) } },
  );

  const closedDoc = await Sprint.findById(closed._id).lean();
  console.log(
    `  ✅ Sprint 1 ปิดแล้ว (${closedDoc?.completedPoints}/${closedDoc?.committedPoints} pts) · Sprint 2 กำลังทำ · Sprint 3 รอเริ่ม`,
  );

  // 7) คอมเมนต์ (เขียนวันที่ย้อนหลังผ่าน driver เพื่อข้าม timestamps อัตโนมัติ)
  for (const c of COMMENTS) {
    const at = day(-c.daysAgo);
    await Comment.collection.insertOne({
      issueId: new mongoose.Types.ObjectId(created.get(c.ref)!.id),
      projectId: project._id,
      authorId: new mongoose.Types.ObjectId(uid[c.who]),
      body: c.body,
      mentions: [],
      reactions: [],
      editedAt: null,
      deletedAt: null,
      createdAt: at,
      updatedAt: at,
      __v: 0,
    });
  }
  console.log(`  ✅ คอมเมนต์ ${COMMENTS.length} ข้อความ`);

  console.log(
    `\n✅ เสร็จ — เข้า /projects/${PROJECT_KEY} ด้วย ${ADMIN_EMAIL} / password123`,
  );
}

main()
  .catch((err) => {
    console.error("❌", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

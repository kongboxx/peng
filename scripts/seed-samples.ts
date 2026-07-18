/**
 * ล้างโปรเจกต์ทดสอบขยะ + สร้างโปรเจกต์ตัวอย่าง 1 อันต่อ 1 เทมเพลต
 * เพื่อให้เดโมโชว์ได้ครบทุกรูปแบบ (kanban = PENG อยู่แล้ว).
 * รัน: node --env-file=.env.local --import tsx scripts/seed-samples.ts
 *
 * ทำอะไร (idempotent — รันซ้ำได้):
 *  1) ลบโปรเจกต์ทิ้งถาวร: KAN, VP, BUGZ + SHOP, SUP (ตัวอย่างเดิม ถ้ามี)
 *     พร้อม issue/board/counter/related docs ทั้งหมด
 *  2) สร้าง SHOP (เทมเพลต scrum) + SUP (เทมเพลต bug) พร้อม backlog ตัวอย่างภาษาไทย
 *  3) ย้ายสถานะบางงานให้บอร์ดกระจายทุกคอลัมน์
 */
import mongoose from "mongoose";

import { connectDB } from "@/server/db/connect";
import {
  Board,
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
import { createProject } from "@/server/services/project.service";
import { createIssue } from "@/server/services/issue.service";
import { transitionIssue } from "@/server/services/transition.service";
import { createSprint, startSprint } from "@/server/services/sprint.service";
import type { ProjectTemplateId } from "@/lib/project-templates";

const DEMO_EMAIL = "demo@peng.local";

// โปรเจกต์ขยะที่ต้องลบทิ้ง (จาก integration test) + คีย์ตัวอย่างที่จะสร้างใหม่
const KEYS_TO_DELETE = ["KAN", "VP", "BUGZ", "SHOP", "SUP"];

interface SeedIssue {
  ref: string; // label ภายในไว้อ้างเป็น parent
  type: string; // ชื่อ issue type (ต้องมีในเทมเพลต)
  summary: string;
  description?: string;
  priority?: "Highest" | "High" | "Medium" | "Low" | "Lowest";
  points?: number;
  parent?: string; // ref ของงานแม่
  status: string; // ชื่อสถานะปลายทาง (ต้องมีใน workflow)
}

interface SampleProject {
  key: string;
  name: string;
  description: string;
  template: ProjectTemplateId;
  issues: SeedIssue[];
  /** sprint ที่จะเริ่ม (active) พร้อมงานในรอบ — เฉพาะเทมเพลต scrum */
  activeSprint?: {
    name: string;
    goal: string;
    days: number; // ระยะ sprint (วัน) นับจากวันนี้
    issueRefs: string[]; // ref ของงานที่อยู่ในรอบนี้ (ที่เหลือคงอยู่ backlog)
  };
}

const SAMPLES: SampleProject[] = [
  {
    key: "SHOP",
    name: "ร้านค้าออนไลน์",
    description:
      "ตัวอย่างเทมเพลต Scrum — วางแผนงานเป็นรอบ sprint มีขั้นตรวจงาน",
    template: "scrum",
    activeSprint: {
      name: "Sprint 1",
      goal: "เปิดให้ลูกค้าซื้อและจ่ายเงินได้ครบวงจร",
      days: 10,
      issueRefs: ["s-cart", "s-pay", "t-gateway", "b-total", "s-search"],
    },
    issues: [
      {
        ref: "epic-checkout",
        type: "Epic",
        summary: "ระบบตะกร้าและชำระเงิน",
        description: "งานหลักฝั่งซื้อขาย ตั้งแต่หยิบสินค้าจนจ่ายเงินสำเร็จ",
        priority: "High",
        status: "In Progress",
      },
      {
        ref: "s-cart",
        type: "Story",
        summary: "ลูกค้าเพิ่มสินค้าใส่ตะกร้าได้",
        description: "เพิ่ม/ลบ/แก้จำนวนสินค้าในตะกร้า + คำนวณยอดรวมสด ๆ",
        priority: "High",
        points: 5,
        parent: "epic-checkout",
        status: "Done",
      },
      {
        ref: "s-pay",
        type: "Story",
        summary: "ชำระเงินผ่านบัตรเครดิต",
        description: "กรอกบัตร + ยืนยัน 3D Secure + ออกใบเสร็จอีเมล",
        priority: "High",
        points: 8,
        parent: "epic-checkout",
        status: "In Review",
      },
      {
        ref: "t-gateway",
        type: "Task",
        summary: "เชื่อมต่อเกตเวย์ชำระเงิน Omise",
        description: "ตั้งค่า API key + webhook รับผลชำระเงิน",
        priority: "Medium",
        points: 5,
        parent: "epic-checkout",
        status: "In Progress",
      },
      {
        ref: "b-total",
        type: "Bug",
        summary: "ยอดรวมตะกร้าคำนวณผิดเมื่อลบสินค้า",
        description: "ลบสินค้าชิ้นสุดท้ายแล้วยอดรวมยังค้างค่าเดิม",
        priority: "High",
        points: 2,
        parent: "epic-checkout",
        status: "In Progress",
      },
      {
        ref: "s-search",
        type: "Story",
        summary: "ค้นหาสินค้าด้วยคำค้น",
        description: "ช่องค้นหา + กรองตามหมวดหมู่และช่วงราคา",
        priority: "Medium",
        points: 5,
        status: "To Do",
      },
      {
        ref: "t-email",
        type: "Task",
        summary: "ตั้งค่าอีเมลยืนยันคำสั่งซื้อ",
        description: "ส่งอีเมลสรุปรายการหลังชำระเงินสำเร็จ",
        priority: "Low",
        points: 3,
        status: "To Do",
      },
      {
        ref: "b-img",
        type: "Bug",
        summary: "รูปสินค้าโหลดช้าบนมือถือ",
        description: "รูปไม่ถูกย่อขนาด ทำให้หน้ารายการสินค้าหน่วงบน 3G",
        priority: "Medium",
        points: 2,
        status: "To Do",
      },
    ],
  },
  {
    key: "SUP",
    name: "ระบบซัพพอร์ตลูกค้า",
    description: "ตัวอย่างเทมเพลตติดตามบั๊ก — Open → Resolved → Closed",
    template: "bug",
    issues: [
      {
        ref: "b-remember",
        type: "Bug",
        summary: "ล็อกอินค้างเมื่อกด 'จำฉันไว้'",
        description: "ติ๊ก remember me แล้วหน้าเว็บหมุนค้างไม่เข้าระบบ",
        priority: "High",
        status: "In Progress",
      },
      {
        ref: "b-upload",
        type: "Bug",
        summary: "อัปโหลดไฟล์แนบเกิน 5MB แล้วขึ้น error ไม่ชัด",
        description: "ควรบอกขนาดสูงสุดที่รับได้แทนข้อความ error ดิบ",
        priority: "Medium",
        status: "Open",
      },
      {
        ref: "b-mail",
        type: "Bug",
        summary: "อีเมลแจ้งเตือนส่งซ้ำเมื่อสถานะเปลี่ยน",
        description: "เปลี่ยนสถานะ ticket 1 ครั้งแต่ผู้ใช้ได้อีเมล 2 ฉบับ",
        priority: "High",
        status: "Resolved",
      },
      {
        ref: "b-dup",
        type: "Bug",
        summary: "กดปุ่มส่งฟอร์มซ้ำได้ทำให้สร้าง ticket ซ้ำ",
        description: "ควร disable ปุ่มระหว่างกำลังส่ง",
        priority: "High",
        status: "Closed",
      },
      {
        ref: "t-audit",
        type: "Task",
        summary: "เพิ่ม log การเข้าถึงสำหรับตรวจสอบย้อนหลัง",
        description: "บันทึกว่าใครเปิดดู ticket ของลูกค้าเมื่อไหร่",
        priority: "Low",
        status: "Open",
      },
      {
        ref: "t-template",
        type: "Task",
        summary: "อัปเดตเทมเพลตอีเมลตอบกลับอัตโนมัติ",
        description: "ปรับข้อความให้เป็นมิตรและใส่ลิงก์ติดตามสถานะ",
        priority: "Medium",
        status: "In Progress",
      },
      {
        ref: "b-dash",
        type: "Bug",
        summary: "หน้า dashboard โหลดนานเมื่อ ticket เยอะ",
        description: "ควรทำ pagination หรือ index ให้ query เร็วขึ้น",
        priority: "Medium",
        status: "Open",
      },
    ],
  },
];

/** ลบโปรเจกต์ทิ้งถาวร + related docs ทั้งหมด (issue/board/counter) */
async function deleteProjectDeep(key: string): Promise<boolean> {
  const project = await Project.findOne({ key }).select("_id key name").lean();
  if (!project) return false;

  const issues = await Issue.find({ projectId: project._id })
    .select("_id")
    .lean();
  const issueIds = issues.map((i) => i._id);

  await Promise.all([
    Issue.deleteMany({ projectId: project._id }),
    StatusHistory.deleteMany({ issueId: { $in: issueIds } }),
    ActivityLog.deleteMany({ issueId: { $in: issueIds } }),
    Comment.deleteMany({ issueId: { $in: issueIds } }),
    Notification.deleteMany({ issueId: { $in: issueIds } }),
    IssueLink.deleteMany({
      $or: [{ sourceId: { $in: issueIds } }, { targetId: { $in: issueIds } }],
    }),
    Board.deleteMany({ projectId: project._id }),
    Counter.deleteOne({ _id: key }),
  ]);
  await Project.deleteOne({ _id: project._id });
  console.log(`  🗑️  ลบ ${key} (${project.name}) + ${issueIds.length} issue`);
  return true;
}

async function seedSample(
  cfg: SampleProject,
  actor: { userId: string; orgId: string },
) {
  const project = await createProject(
    {
      key: cfg.key,
      name: cfg.name,
      description: cfg.description,
      template: cfg.template,
    },
    { ...actor, orgRole: "Admin" },
  );

  const typeId = (name: string) => {
    const t = project.issueTypes.find((it) => it.name === name);
    if (!t) throw new Error(`[${cfg.key}] ไม่พบ issue type "${name}"`);
    return t._id.toString();
  };
  const statusId = (name: string) => {
    const s = project.workflow.statuses.find((st) => st.name === name);
    if (!s) throw new Error(`[${cfg.key}] ไม่พบสถานะ "${name}"`);
    return s._id.toString();
  };
  const initialName = project.workflow.statuses
    .slice()
    .sort((a, b) => a.order - b.order)[0].name;

  // สร้าง issue ตามลำดับ (แม่ก่อน เพื่อให้ลูกอ้าง parent ได้)
  const idByRef = new Map<string, { id: string; key: string }>();
  for (const s of cfg.issues) {
    const issue = await createIssue(
      cfg.key,
      {
        typeId: typeId(s.type),
        summary: s.summary,
        description: s.description,
        priority: s.priority,
        storyPoints: s.points ?? null,
        parentId: s.parent ? idByRef.get(s.parent)?.id : undefined,
        assigneeId: actor.userId,
      },
      actor.userId,
    );
    idByRef.set(s.ref, { id: issue._id.toString(), key: issue.key });
  }

  // ย้ายสถานะให้กระจายทุกคอลัมน์ (ข้ามงานที่อยู่สถานะเริ่มต้นแล้ว)
  let moved = 0;
  for (const s of cfg.issues) {
    if (s.status === initialName) continue;
    const created = idByRef.get(s.ref)!;
    await transitionIssue(created.key, statusId(s.status), actor.userId);
    moved++;
  }

  // เริ่ม sprint (scrum) — ใส่งานที่เลือกลงรอบแล้ว start เพื่อให้บอร์ด scrum มีงานโชว์
  let sprintNote = "";
  if (cfg.activeSprint) {
    const now = new Date();
    const end = new Date(now.getTime() + cfg.activeSprint.days * 86400000);
    const sprint = await createSprint(
      cfg.key,
      {
        name: cfg.activeSprint.name,
        goal: cfg.activeSprint.goal,
        startDate: now.toISOString(),
        endDate: end.toISOString(),
      },
      actor.userId,
    );
    const ids = cfg.activeSprint.issueRefs.map((r) => idByRef.get(r)!.id);
    await Issue.updateMany({ _id: { $in: ids } }, { sprintId: sprint._id });
    await startSprint(sprint._id.toString(), actor.userId);
    sprintNote = `, sprint "${sprint.name}" active (${ids.length} งานในรอบ)`;
  }

  console.log(
    `  ✅ ${cfg.key} (${cfg.template}) — ${cfg.issues.length} งาน, ย้ายสถานะ ${moved}${sprintNote}`,
  );
}

async function main() {
  await connectDB();

  const demo = await User.findOne({ email: DEMO_EMAIL })
    .select("_id defaultOrgId")
    .lean();
  if (!demo) throw new Error(`ไม่พบ demo user ${DEMO_EMAIL}`);
  if (!demo.defaultOrgId) throw new Error("demo user ไม่มี defaultOrgId");
  const actor = {
    userId: demo._id.toString(),
    orgId: demo.defaultOrgId.toString(),
  };

  // 1) ลบโปรเจกต์ขยะ + ตัวอย่างเดิม
  console.log("ลบโปรเจกต์ทดสอบ/ตัวอย่างเดิม:");
  let deleted = 0;
  for (const key of KEYS_TO_DELETE) {
    if (await deleteProjectDeep(key)) deleted++;
  }
  if (deleted === 0) console.log("  • ไม่พบโปรเจกต์ที่ต้องลบ");

  // 2) สร้างตัวอย่างใหม่ 1 อันต่อเทมเพลต
  console.log("\nสร้างโปรเจกต์ตัวอย่าง:");
  for (const cfg of SAMPLES) {
    await seedSample(cfg, actor);
  }

  console.log(
    "\n✅ เสร็จ — sidebar เหลือ PENG (kanban) + SHOP (scrum) + SUP (bug)",
  );
}

main()
  .catch((err) => {
    console.error("❌", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

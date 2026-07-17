/**
 * เทมเพลตโปรเจกต์ (client-safe metadata) — ใช้ทั้งฝั่งฟอร์มเลือกเทมเพลต
 * และ zod schema. ตัว "seed จริง" (workflow/issueTypes/board) อยู่ที่
 * server: project-defaults.ts (keyed ด้วย id เดียวกัน)
 */

export const PROJECT_TEMPLATE_IDS = ["kanban", "scrum", "bug"] as const;
export type ProjectTemplateId = (typeof PROJECT_TEMPLATE_IDS)[number];

export const DEFAULT_TEMPLATE_ID: ProjectTemplateId = "kanban";

export interface ProjectTemplateMeta {
  id: ProjectTemplateId;
  name: string;
  tagline: string;
  description: string;
  icon: string;
  /** ชื่อคอลัมน์ตัวอย่าง (โชว์ preview ในการ์ดเลือกเทมเพลต) */
  columns: string[];
}

export const PROJECT_TEMPLATES: ProjectTemplateMeta[] = [
  {
    id: "kanban",
    name: "Kanban",
    tagline: "ไหลงานต่อเนื่อง",
    description:
      "บอร์ดแบบดึงงานทีละใบ เหมาะกับงานที่มาเรื่อย ๆ ไม่มีรอบ sprint",
    icon: "📋",
    columns: ["To Do", "In Progress", "Done"],
  },
  {
    id: "scrum",
    name: "Scrum",
    tagline: "ทำเป็นรอบ sprint",
    description: "มีขั้นตรวจงาน (In Review) เหมาะกับทีมที่วางแผนงานเป็นรอบ",
    icon: "🏃",
    columns: ["To Do", "In Progress", "In Review", "Done"],
  },
  {
    id: "bug",
    name: "ติดตามบั๊ก",
    tagline: "โฟกัสที่ข้อผิดพลาด",
    description: "workflow แบบ Open → Resolved → Closed เน้นประเภทงาน Bug/Task",
    icon: "🐞",
    columns: ["Open", "In Progress", "Resolved", "Closed"],
  },
];

export function getTemplateMeta(id: ProjectTemplateId): ProjectTemplateMeta {
  return PROJECT_TEMPLATES.find((t) => t.id === id) ?? PROJECT_TEMPLATES[0];
}

/** domain constants ใช้ได้ทั้ง client และ server */

export const STATUS_CATEGORIES = ["TODO", "IN_PROGRESS", "DONE"] as const;
export type StatusCategory = (typeof STATUS_CATEGORIES)[number];

export const PRIORITIES = [
  "Highest",
  "High",
  "Medium",
  "Low",
  "Lowest",
] as const;
export type Priority = (typeof PRIORITIES)[number];
export const DEFAULT_PRIORITY: Priority = "Medium";

/** ระดับชั้น issue type (OQ-6: 3 ชั้น) — Epic(3) > Story/Task/Bug(2) > Subtask(1) */
export const ISSUE_LEVEL = {
  SUBTASK: 1,
  STANDARD: 2,
  EPIC: 3,
} as const;
export type IssueLevel = (typeof ISSUE_LEVEL)[keyof typeof ISSUE_LEVEL];

export const SUMMARY_MAX = 255;

/** ชนิดฟิลด์กำหนดเอง (custom field) ต่อโปรเจกต์ */
export const CUSTOM_FIELD_TYPES = [
  "text",
  "number",
  "select",
  "multiselect",
  "checkbox",
  "date",
] as const;
export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];

/** อีโมจิ reaction ที่อนุญาตบนคอมเมนต์ (จำกัดชุด กัน abuse) */
export const REACTION_EMOJIS = ["👍", "❤️", "🎉", "🚀", "👀", "😄"] as const;
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

/**
 * ชนิดความสัมพันธ์ระหว่างงาน (issue link) — เก็บทิศทางเดียว (source→target)
 * แล้วแสดง label ตามฝั่งที่กำลังดู (outward = ฝั่ง source, inward = ฝั่ง target).
 */
export const LINK_TYPES = {
  blocks: { outward: "บล็อก", inward: "ถูกบล็อกโดย" },
  relates: { outward: "เกี่ยวข้องกับ", inward: "เกี่ยวข้องกับ" },
  duplicates: { outward: "ซ้ำกับ", inward: "ถูกซ้ำโดย" },
} as const;
export type LinkType = keyof typeof LINK_TYPES;
export const LINK_TYPE_KEYS = Object.keys(LINK_TYPES) as LinkType[];

/**
 * ตัวเลือกความสัมพันธ์สำหรับ dropdown ตอนสร้างลิงก์ (มุมมองจากงานปัจจุบัน).
 * fromSource=false = งานปัจจุบันเป็น target (สลับทิศ source/target ตอนบันทึก).
 */
export const LINK_RELATIONSHIPS = [
  { value: "blocks", label: "บล็อก", type: "blocks", fromSource: true },
  {
    value: "blocked-by",
    label: "ถูกบล็อกโดย",
    type: "blocks",
    fromSource: false,
  },
  {
    value: "relates",
    label: "เกี่ยวข้องกับ",
    type: "relates",
    fromSource: true,
  },
  {
    value: "duplicates",
    label: "ซ้ำกับ",
    type: "duplicates",
    fromSource: true,
  },
  {
    value: "duplicated-by",
    label: "ถูกซ้ำโดย",
    type: "duplicates",
    fromSource: false,
  },
] as const satisfies readonly {
  value: string;
  label: string;
  type: LinkType;
  fromSource: boolean;
}[];
export type LinkRelationship = (typeof LINK_RELATIONSHIPS)[number]["value"];

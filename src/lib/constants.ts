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

/** อีโมจิ reaction ที่อนุญาตบนคอมเมนต์ (จำกัดชุด กัน abuse) */
export const REACTION_EMOJIS = ["👍", "❤️", "🎉", "🚀", "👀", "😄"] as const;
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

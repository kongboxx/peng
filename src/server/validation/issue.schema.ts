import { z } from "zod";

import { PRIORITIES, SUMMARY_MAX } from "@/lib/constants";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "รหัสอ้างอิงไม่ถูกต้อง");

export const createIssueSchema = z.object({
  typeId: objectId,
  summary: z.string().trim().min(1, "กรุณากรอกหัวข้องาน").max(SUMMARY_MAX),
  description: z.string().trim().max(20000).optional(),
  parentId: objectId.nullable().optional(),
  assigneeId: objectId.nullable().optional(),
  priority: z.enum(PRIORITIES).optional(),
  storyPoints: z.coerce.number().min(0).nullable().optional(),
  labels: z.array(z.string().trim()).optional(),
  startDate: z.coerce.date().nullable().optional(),
  dueDate: z.coerce.date().nullable().optional(),
  customFields: z.record(z.string(), z.unknown()).optional(),
});

export const updateIssueSchema = z.object({
  // เปลี่ยนประเภทงานได้ (Task ↔ Bug ฯลฯ) — service จะตรวจ hierarchy ซ้ำให้
  // เพราะการเปลี่ยน level อาจทำให้ความสัมพันธ์กับ parent เดิมผิดกติกา
  typeId: objectId.optional(),
  summary: z.string().trim().min(1).max(SUMMARY_MAX).optional(),
  description: z.string().trim().max(20000).optional(),
  priority: z.enum(PRIORITIES).optional(),
  assigneeId: objectId.nullable().optional(),
  parentId: objectId.nullable().optional(),
  storyPoints: z.coerce.number().min(0).nullable().optional(),
  labels: z.array(z.string().trim()).optional(),
  // วันเริ่ม + กำหนดส่ง (roadmap) — "" จาก client → null (ล้างค่า)
  startDate: z.coerce.date().nullable().optional(),
  dueDate: z.coerce.date().nullable().optional(),
  customFields: z.record(z.string(), z.unknown()).optional(),
  // BR-011 optimistic lock — client ต้องส่ง version ล่าสุดที่ตัวเองเห็น
  version: z.coerce.number().int().min(0),
});

export type CreateIssueInput = z.infer<typeof createIssueSchema>;
export type UpdateIssueInput = z.infer<typeof updateIssueSchema>;

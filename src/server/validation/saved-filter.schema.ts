import { z } from "zod";

/** ชุดเงื่อนไขของบอร์ด — array ของค่าที่เลือก + ข้อความค้นหา */
export const filterCriteriaSchema = z.object({
  text: z.string().trim().max(200).default(""),
  assignee: z.array(z.string()).max(50).default([]),
  type: z.array(z.string()).max(50).default([]),
  label: z.array(z.string()).max(50).default([]),
  priority: z.array(z.string()).max(50).default([]),
});

export const createSavedFilterSchema = z.object({
  name: z.string().trim().min(1, "กรุณาตั้งชื่อตัวกรอง").max(60),
  criteria: filterCriteriaSchema,
});

export type CreateSavedFilterInput = z.infer<typeof createSavedFilterSchema>;

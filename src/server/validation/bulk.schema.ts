import { z } from "zod";

import { PRIORITIES } from "@/lib/constants";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "รหัสอ้างอิงไม่ถูกต้อง");

/**
 * แก้ไขหลายงานพร้อมกัน (bulk edit สไตล์ Jira) — ระบุเฉพาะ field ที่ต้องการเปลี่ยน.
 * ต้องมีการเปลี่ยนแปลงอย่างน้อยหนึ่งอย่าง.
 */
export const bulkUpdateSchema = z.object({
  issueKeys: z.array(z.string().trim().min(1)).min(1).max(100),
  changes: z
    .object({
      // null = ล้างผู้รับผิดชอบ, undefined = ไม่แตะ field นี้
      assigneeId: objectId.nullable().optional(),
      priority: z.enum(PRIORITIES).optional(),
      addLabels: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    })
    .refine(
      (c) =>
        c.assigneeId !== undefined ||
        c.priority !== undefined ||
        (c.addLabels?.length ?? 0) > 0,
      { message: "ต้องระบุการเปลี่ยนแปลงอย่างน้อยหนึ่งอย่าง" },
    ),
});

export type BulkUpdateInput = z.infer<typeof bulkUpdateSchema>;

import { z } from "zod";

export const createSprintSchema = z.object({
  name: z.string().trim().min(1, "กรุณากรอกชื่อ sprint").max(100),
  goal: z.string().trim().max(500).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
});

/** ปิด sprint: เลือกปลายทางของงานค้าง (status≠Done) — backlog หรือ sprint ปลายทาง (BR-009) */
export const completeSprintSchema = z.object({
  moveUnfinishedTo: z
    .union([z.literal("backlog"), z.string().regex(/^[a-f\d]{24}$/i)])
    .default("backlog"),
});

export type CreateSprintInput = z.infer<typeof createSprintSchema>;
export type CompleteSprintInput = z.infer<typeof completeSprintSchema>;

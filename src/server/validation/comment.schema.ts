import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "รหัสไม่ถูกต้อง");

export const createCommentSchema = z.object({
  body: z.string().trim().min(1, "กรุณาพิมพ์ข้อความ").max(5000),
  mentions: z.array(objectId).max(50).optional().default([]),
});

export const updateCommentSchema = z.object({
  body: z.string().trim().min(1, "กรุณาพิมพ์ข้อความ").max(5000),
  mentions: z.array(objectId).max(50).optional().default([]),
});

export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type UpdateCommentInput = z.infer<typeof updateCommentSchema>;

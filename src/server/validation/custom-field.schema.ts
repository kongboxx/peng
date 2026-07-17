import { z } from "zod";

import { CUSTOM_FIELD_TYPES } from "@/lib/constants";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "รหัสอ้างอิงไม่ถูกต้อง");
const optionLabel = z.string().trim().min(1, "กรุณากรอกป้ายตัวเลือก").max(100);

export const addCustomFieldSchema = z.object({
  name: z.string().trim().min(1, "กรุณากรอกชื่อฟิลด์").max(100),
  type: z.enum(CUSTOM_FIELD_TYPES),
  required: z.coerce.boolean().default(false),
  options: z.array(z.object({ label: optionLabel })).default([]),
});

export const updateCustomFieldSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  required: z.coerce.boolean().optional(),
  // ส่ง options ทั้งชุด: มี _id = ตัวเดิม, ไม่มี = ตัวใหม่ (service ออก id ให้)
  options: z
    .array(z.object({ _id: objectId.optional(), label: optionLabel }))
    .optional(),
});

export type AddCustomFieldInput = z.input<typeof addCustomFieldSchema>;
export type UpdateCustomFieldInput = z.infer<typeof updateCustomFieldSchema>;

import { z } from "zod";

/** key: ตัวใหญ่ขึ้นต้นด้วยตัวอักษร 2–10 ตัว เช่น "PENG", "APP2" */
export const projectKeySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^[A-Z][A-Z0-9]{1,9}$/,
    "key ต้องเป็นตัวอักษร/ตัวเลข 2–10 ตัว ขึ้นต้นด้วยตัวอักษร",
  );

export const createProjectSchema = z.object({
  key: projectKeySchema,
  name: z.string().trim().min(1, "กรุณากรอกชื่อโปรเจกต์").max(100),
  description: z.string().trim().max(2000).optional(),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(2000).optional(),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

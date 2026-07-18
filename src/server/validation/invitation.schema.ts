import { z } from "zod";

import { PROJECT_ROLES } from "@/server/auth/rbac";

/** บทบาทในโปรเจกต์ (ใช้ทั้งตอนเชิญและตอนเปลี่ยนบทบาท) */
export const projectRoleSchema = z.enum(PROJECT_ROLES);

/** ข้อมูลตอนเชิญสมาชิกเข้าโปรเจกต์ */
export const inviteSchema = z.object({
  email: z.email("อีเมลไม่ถูกต้อง"),
  role: projectRoleSchema,
});

export type InviteInput = z.infer<typeof inviteSchema>;

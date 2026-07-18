import { randomBytes } from "node:crypto";

import { type ProjectRole, type Membership } from "@/server/auth/rbac";

/** อายุคำเชิญเริ่มต้น (วัน) */
export const INVITE_TTL_DAYS = 14;

/** normalize อีเมลก่อนเทียบ/บันทึก */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** token สุ่มเดาไม่ได้สำหรับลิงก์ /invite/<token> */
export function generateInviteToken(): string {
  return randomBytes(32).toString("hex");
}

/** วันหมดอายุ = now + days */
export function expiryFromNow(days: number, now: Date = new Date()): Date {
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
}

/** คำเชิญยัง claim ได้ไหม (pending + ยังไม่หมดอายุ) */
export function isInvitationClaimable(
  status: string,
  expiresAt: Date,
  now: Date,
): boolean {
  return status === "pending" && expiresAt.getTime() > now.getTime();
}

/** actor ให้บทบาทนี้ได้ไหม — ให้ Admin ได้เฉพาะ Admin */
export function canGrantRole(
  actorRole: ProjectRole,
  targetRole: ProjectRole,
): boolean {
  if (targetRole === "Admin") return actorRole === "Admin";
  return true;
}

/** target เป็น Admin คนสุดท้ายของโปรเจกต์ไหม (กันลบ/ลดขั้น) */
export function isLastAdmin(
  members: readonly Membership[],
  targetUserId: string,
): boolean {
  const target = members.find((m) => m.userId === targetUserId);
  if (!target || target.role !== "Admin") return false;
  return members.filter((m) => m.role === "Admin").length === 1;
}

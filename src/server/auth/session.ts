import { auth } from "./auth";
import { errors } from "@/server/errors/AppError";

export interface SessionUser {
  userId: string;
  orgId?: string;
}

/** ดึง user จาก session — ไม่มี → 401 (ใช้ในทุก route handler/action ที่ต้องล็อกอิน) */
export async function requireUser(): Promise<SessionUser> {
  const session = await auth();
  if (!session?.user?.id) {
    throw errors.unauthenticated();
  }
  return { userId: session.user.id, orgId: session.user.orgId };
}

/** เหมือน requireUser แต่บังคับต้องมี org (สำหรับ action ที่ผูกกับ org) */
export async function requireUserWithOrg(): Promise<Required<SessionUser>> {
  const user = await requireUser();
  if (!user.orgId) {
    throw errors.unprocessable("บัญชีนี้ยังไม่ได้ผูกกับองค์กร");
  }
  return { userId: user.userId, orgId: user.orgId };
}

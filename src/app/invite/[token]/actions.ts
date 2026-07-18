"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { auth } from "@/server/auth/auth";
import { acceptInvitation } from "@/server/services/invitation.service";
import { isAppError, errors } from "@/server/errors/AppError";

export async function acceptInvitationAction(
  token: string,
): Promise<{ error: string } | void> {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    // คืน { error } เหมือน error path อื่นแทนการ throw — session อาจหมดอายุ
    // ระหว่างเปิดหน้านี้ค้างไว้ ถ้า throw จะกลายเป็น unhandled server action
    // rejection ที่ผู้ใช้ไม่เห็นข้อความไทยเลย
    return { error: errors.unauthenticated().message };
  }
  let projectKey: string;
  try {
    const res = await acceptInvitation(
      token,
      session.user.id,
      session.user.email,
    );
    projectKey = res.projectKey;
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[acceptInvitationAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
  // sidebar/รายการโปรเจกต์อ่านจาก (app)/layout.tsx — ต้อง revalidate ทั้ง layout
  // (ตามแบบเดียวกับ updateProfileAction) ไม่งั้นโปรเจกต์ที่เพิ่งเข้าร่วมจะไม่โผล่
  // จนกว่าจะ navigate ครั้งถัดไป — ต้องอยู่นอก try/catch เสมอ: redirect() ด้านล่าง
  // throw NEXT_REDIRECT เป็นสัญญาณควบคุม flow ไม่ใช่ error จริง ถ้าอยู่ใน try/catch
  // จะโดน catch ทับจนการ navigate พัง
  revalidatePath("/", "layout");
  redirect(`/projects/${projectKey}/board`);
}

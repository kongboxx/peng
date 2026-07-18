"use server";

import { redirect } from "next/navigation";

import { auth } from "@/server/auth/auth";
import { acceptInvitation } from "@/server/services/invitation.service";
import { isAppError, errors } from "@/server/errors/AppError";

export async function acceptInvitationAction(
  token: string,
): Promise<{ error: string } | void> {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    throw errors.unauthenticated();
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
  redirect(`/projects/${projectKey}/board`);
}

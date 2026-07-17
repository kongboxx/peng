"use server";

import { redirect } from "next/navigation";

import { requireUser, requireUserWithOrg } from "@/server/auth/session";
import {
  createProject,
  updateProject,
} from "@/server/services/project.service";
import {
  createProjectSchema,
  updateProjectSchema,
} from "@/server/validation/project.schema";
import { isAppError } from "@/server/errors/AppError";
import { zodFieldErrors, type FormState } from "@/lib/form";

export async function createProjectAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId, orgId } = await requireUserWithOrg();

  const parsed = createProjectSchema.safeParse({
    key: formData.get("key"),
    name: formData.get("name"),
    description: formData.get("description") || undefined,
    template: formData.get("template") || undefined,
  });
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error) };

  let createdKey: string;
  try {
    const project = await createProject(parsed.data, {
      userId,
      orgId,
      orgRole: "Admin",
    });
    createdKey = project.key;
  } catch (err) {
    if (isAppError(err)) {
      return {
        error: err.message,
        fieldErrors: err.field ? { [err.field]: err.message } : undefined,
      };
    }
    console.error("[createProjectAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }

  redirect(`/projects/${createdKey}`);
}

export async function updateProjectAction(
  key: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId } = await requireUser();

  const parsed = updateProjectSchema.safeParse({
    name: formData.get("name") || undefined,
    description: formData.get("description") || undefined,
  });
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error) };

  try {
    await updateProject(key, parsed.data, userId);
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[updateProjectAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }

  redirect(`/projects/${key}`);
}

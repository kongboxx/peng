"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/server/auth/session";
import {
  addCustomField,
  updateCustomField,
  deleteCustomField,
  reorderCustomField,
} from "@/server/services/custom-field.service";
import {
  updateProjectMemberRole,
  removeProjectMember,
} from "@/server/services/project.service";
import {
  inviteToProject,
  revokeInvitation,
} from "@/server/services/invitation.service";
import { isAppError } from "@/server/errors/AppError";
import { zodFieldErrors, type FormState } from "@/lib/form";
import { z } from "zod";

/** อ่าน option labels จาก textarea (บรรทัดละตัวเลือก) */
function parseOptionLines(formData: FormData): { label: string }[] {
  const raw = formData.get("options");
  if (typeof raw !== "string") return [];
  return raw
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((label) => ({ label }));
}

const typeSchema = z.enum([
  "text",
  "number",
  "select",
  "multiselect",
  "checkbox",
  "date",
]);

export async function addCustomFieldAction(
  projectKey: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId } = await requireUser();

  const type = typeSchema.safeParse(formData.get("type"));
  if (!type.success) return { fieldErrors: { type: "เลือกชนิดฟิลด์" } };

  const input = {
    name: formData.get("name"),
    type: type.data,
    required: formData.get("required") === "on",
    options: parseOptionLines(formData),
  };

  try {
    await addCustomField(projectKey, input, userId);
  } catch (err) {
    if (err instanceof z.ZodError) return { fieldErrors: zodFieldErrors(err) };
    if (isAppError(err)) {
      return {
        error: err.message,
        fieldErrors: err.field ? { [err.field]: err.message } : undefined,
      };
    }
    console.error("[addCustomFieldAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }

  revalidatePath(`/projects/${projectKey}/settings`);
  return {};
}

export async function updateCustomFieldAction(
  projectKey: string,
  fieldId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId } = await requireUser();

  const input = {
    name: formData.get("name") ?? undefined,
    required: formData.get("required") === "on",
    options: formData.has("options") ? parseOptionLines(formData) : undefined,
  };

  try {
    await updateCustomField(projectKey, fieldId, input, userId);
  } catch (err) {
    if (err instanceof z.ZodError) return { fieldErrors: zodFieldErrors(err) };
    if (isAppError(err)) return { error: err.message };
    console.error("[updateCustomFieldAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }

  revalidatePath(`/projects/${projectKey}/settings`);
  return {};
}

export async function deleteCustomFieldAction(
  projectKey: string,
  fieldId: string,
): Promise<{ ok: true } | { error: string }> {
  const { userId } = await requireUser();
  try {
    await deleteCustomField(projectKey, fieldId, userId);
    revalidatePath(`/projects/${projectKey}/settings`);
    return { ok: true };
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[deleteCustomFieldAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}

export async function reorderCustomFieldAction(
  projectKey: string,
  fieldId: string,
  direction: "up" | "down",
): Promise<{ ok: true } | { error: string }> {
  const { userId } = await requireUser();
  try {
    await reorderCustomField(projectKey, fieldId, direction, userId);
    revalidatePath(`/projects/${projectKey}/settings`);
    return { ok: true };
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[reorderCustomFieldAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}

/** ผลลัพธ์ของ inviteMemberAction — ต่อยอด FormState */
export interface InviteFormState extends FormState {
  added?: string; // ชื่อคนที่เพิ่มเข้าทันที
  pending?: { token: string; email: string }; // คนที่ยังไม่มีบัญชี
}

export async function inviteMemberAction(
  projectKey: string,
  _prev: InviteFormState,
  formData: FormData,
): Promise<InviteFormState> {
  const { userId } = await requireUser();
  const input = {
    email: formData.get("email"),
    role: formData.get("role"),
  };
  try {
    const result = await inviteToProject(projectKey, input, userId);
    revalidatePath(`/projects/${projectKey}/settings`);
    if (result.status === "added") return { added: result.name };
    return { pending: { token: result.token, email: result.email } };
  } catch (err) {
    if (err instanceof z.ZodError) return { fieldErrors: zodFieldErrors(err) };
    if (isAppError(err)) {
      return {
        error: err.message,
        fieldErrors: err.field ? { [err.field]: err.message } : undefined,
      };
    }
    console.error("[inviteMemberAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}

export async function changeMemberRoleAction(
  projectKey: string,
  targetUserId: string,
  role: string,
): Promise<{ ok: true } | { error: string }> {
  const { userId } = await requireUser();
  try {
    await updateProjectMemberRole(projectKey, targetUserId, role, userId);
    revalidatePath(`/projects/${projectKey}/settings`);
    return { ok: true };
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[changeMemberRoleAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}

export async function removeMemberAction(
  projectKey: string,
  targetUserId: string,
): Promise<{ ok: true } | { error: string }> {
  const { userId } = await requireUser();
  try {
    await removeProjectMember(projectKey, targetUserId, userId);
    revalidatePath(`/projects/${projectKey}/settings`);
    return { ok: true };
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[removeMemberAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}

export async function revokeInvitationAction(
  projectKey: string,
  invitationId: string,
): Promise<{ ok: true } | { error: string }> {
  const { userId } = await requireUser();
  try {
    await revokeInvitation(invitationId, userId);
    revalidatePath(`/projects/${projectKey}/settings`);
    return { ok: true };
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[revokeInvitationAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}

"use server";

import { redirect } from "next/navigation";

import { requireUser } from "@/server/auth/session";
import { createIssue, updateIssue } from "@/server/services/issue.service";
import { isAppError } from "@/server/errors/AppError";
import type { FormState } from "@/lib/form";

function str(formData: FormData, key: string): string | undefined {
  const v = formData.get(key);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}

function parseLabels(formData: FormData): string[] | undefined {
  const raw = str(formData, "labels");
  if (!raw) return undefined;
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function createIssueAction(
  projectKey: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId } = await requireUser();

  const sp = str(formData, "storyPoints");
  const input = {
    typeId: str(formData, "typeId"),
    summary: str(formData, "summary"),
    description: str(formData, "description"),
    priority: str(formData, "priority"),
    parentId: str(formData, "parentId"),
    assigneeId: str(formData, "assigneeId"),
    storyPoints: sp !== undefined ? Number(sp) : undefined,
    labels: parseLabels(formData),
  };

  let createdKey: string;
  try {
    const issue = await createIssue(projectKey, input, userId);
    createdKey = issue.key;
  } catch (err) {
    if (isAppError(err)) {
      return {
        error: err.message,
        fieldErrors: err.field ? { [err.field]: err.message } : undefined,
      };
    }
    console.error("[createIssueAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }

  redirect(`/projects/${projectKey}/issues/${createdKey}`);
}

export async function updateIssueAction(
  projectKey: string,
  issueKey: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId } = await requireUser();

  const sp = str(formData, "storyPoints");
  const input = {
    summary: str(formData, "summary"),
    description: str(formData, "description"),
    priority: str(formData, "priority"),
    assigneeId: str(formData, "assigneeId") ?? null,
    storyPoints: sp !== undefined ? Number(sp) : null,
    labels: parseLabels(formData),
    version: Number(formData.get("version")),
  };

  try {
    await updateIssue(issueKey, input, userId);
  } catch (err) {
    if (isAppError(err)) {
      return {
        error: err.message,
        fieldErrors: err.field ? { [err.field]: err.message } : undefined,
      };
    }
    console.error("[updateIssueAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }

  redirect(`/projects/${projectKey}/issues/${issueKey}`);
}

"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { requireUser } from "@/server/auth/session";
import {
  createIssue,
  updateIssue,
  setWatching,
} from "@/server/services/issue.service";
import {
  createSubtask,
  toggleSubtask,
  type SubtaskView,
} from "@/server/services/subtask.service";
import {
  createLink,
  deleteLink,
  searchLinkTargets,
  type IssueLinkView,
  type LinkTargetOption,
} from "@/server/services/issue-link.service";
import { isAppError } from "@/server/errors/AppError";
import type { FormState } from "@/lib/form";

type SubtaskResult = { subtask: SubtaskView } | { error: string };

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
    // input type=date อยู่ในฟอร์มเสมอ → ว่าง = ผู้ใช้ตั้งใจล้างค่า
    startDate: str(formData, "startDate") ?? null,
    dueDate: str(formData, "dueDate") ?? null,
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

/** ติดตาม/เลิกติดตาม issue ของตัวเอง (FR-015) — สมาชิกทุก role ทำได้ */
export async function toggleWatchAction(
  projectKey: string,
  issueKey: string,
  watch: boolean,
): Promise<{ watching: boolean; count: number } | { error: string }> {
  const { userId } = await requireUser();
  try {
    const result = await setWatching(issueKey, userId, watch);
    revalidatePath(`/projects/${projectKey}/issues/${issueKey}`);
    return result;
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[toggleWatchAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}

type LinkResult = { link: IssueLinkView } | { error: string };

/** ค้นหางานปลายทางสำหรับ typeahead ตอนสร้างลิงก์ (ในโปรเจกต์เดียวกัน) */
export async function searchLinkTargetsAction(
  projectKey: string,
  sourceKey: string,
  query: string,
): Promise<{ results: LinkTargetOption[] } | { error: string }> {
  const { userId } = await requireUser();
  try {
    const results = await searchLinkTargets(
      projectKey,
      sourceKey,
      query,
      userId,
    );
    return { results };
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[searchLinkTargetsAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}

/** สร้างลิงก์ความสัมพันธ์ระหว่างงาน (blocks/relates/duplicates) */
export async function linkIssueAction(
  projectKey: string,
  currentKey: string,
  relationship: string,
  otherKey: string,
): Promise<LinkResult> {
  const { userId } = await requireUser();
  try {
    const link = await createLink(
      projectKey,
      currentKey,
      relationship,
      otherKey,
      userId,
    );
    revalidatePath(`/projects/${projectKey}/issues/${currentKey}`);
    return { link };
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[linkIssueAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}

/** ลบลิงก์ความสัมพันธ์ */
export async function unlinkIssueAction(
  projectKey: string,
  currentKey: string,
  linkId: string,
): Promise<{ ok: true } | { error: string }> {
  const { userId } = await requireUser();
  try {
    await deleteLink(projectKey, currentKey, linkId, userId);
    revalidatePath(`/projects/${projectKey}/issues/${currentKey}`);
    return { ok: true };
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[unlinkIssueAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}

/** เพิ่มงานย่อยแบบ inline จาก checklist บนหน้างานหลัก (D3) */
export async function addSubtaskAction(
  projectKey: string,
  parentKey: string,
  summary: string,
): Promise<SubtaskResult> {
  const { userId } = await requireUser();
  const clean = summary.trim();
  if (!clean) return { error: "กรุณากรอกหัวข้องานย่อย" };

  try {
    const subtask = await createSubtask(projectKey, parentKey, clean, userId);
    revalidatePath(`/projects/${projectKey}/issues/${parentKey}`);
    return { subtask };
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[addSubtaskAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}

/** ติ๊ก done/undone งานย่อยจาก checklist (D3) */
export async function toggleSubtaskAction(
  projectKey: string,
  parentKey: string,
  subtaskKey: string,
  done: boolean,
): Promise<SubtaskResult> {
  const { userId } = await requireUser();

  try {
    const subtask = await toggleSubtask(projectKey, subtaskKey, done, userId);
    revalidatePath(`/projects/${projectKey}/issues/${parentKey}`);
    return { subtask };
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[toggleSubtaskAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}

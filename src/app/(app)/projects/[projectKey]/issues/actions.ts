"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { requireUser } from "@/server/auth/session";
import {
  createIssue,
  updateIssue,
  setWatching,
  listIssuesForProject,
} from "@/server/services/issue.service";
import {
  getProjectForUser,
  getMemberOptions,
} from "@/server/services/project.service";
import { can } from "@/server/auth/rbac";
import type { ICustomFieldDef } from "@/server/models";
import type {
  IssueTypeOption,
  PickerOption,
  CustomFieldView,
} from "@/components/issue/types";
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

/** ประกอบค่า custom field จาก FormData (ต้องรู้ชนิดจาก def) */
function parseCustomFields(
  formData: FormData,
  defs: ICustomFieldDef[],
): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  for (const f of defs) {
    const id = f._id.toString();
    const key = `cf_${id}`;
    if (f.type === "multiselect") {
      // [] = ล้างค่า; validateCustomFields จัดการ empty (skip ตอน create / null ตอน update)
      out[id] = formData
        .getAll(key)
        .filter((v): v is string => typeof v === "string" && v.trim() !== "")
        .map((v) => v.trim());
    } else if (f.type === "checkbox") {
      // hidden mirror + checkbox → เอาค่าท้ายสุด
      const all = formData
        .getAll(key)
        .filter((v): v is string => typeof v === "string");
      const last = all[all.length - 1];
      out[id] = last === "true" || last === "on";
    } else {
      // "" = ล้างค่า (ส่งเข้า validateCustomFields ให้ตัดสินใจ)
      const v = formData.get(key);
      out[id] = typeof v === "string" ? v.trim() : "";
    }
  }
  return Object.keys(out).length ? out : undefined;
}

export async function createIssueAction(
  projectKey: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId } = await requireUser();

  const sp = str(formData, "storyPoints");
  let createdKey: string;
  try {
    const { project } = await getProjectForUser(projectKey, userId);
    const input = {
      typeId: str(formData, "typeId"),
      summary: str(formData, "summary"),
      description: str(formData, "description"),
      priority: str(formData, "priority"),
      parentId: str(formData, "parentId"),
      assigneeId: str(formData, "assigneeId"),
      storyPoints: sp !== undefined ? Number(sp) : undefined,
      labels: parseLabels(formData),
      customFields: parseCustomFields(formData, project.customFields ?? []),
    };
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

/** state ของฟอร์มสร้างงานในโหมด modal — ไม่ redirect แต่คืน key ที่สร้าง */
export type CreateIssueState = FormState & {
  ok?: boolean;
  createdKey?: string;
};

/**
 * สร้างงานจาก modal (ปุ่ม Create กลาง) — เหมือน createIssueAction แต่ไม่ redirect
 * ออกจากหน้า: คืน { ok, createdKey } แล้วให้ client ปิด modal + refresh หน้าเดิม.
 */
export async function createIssueModalAction(
  projectKey: string,
  _prev: CreateIssueState,
  formData: FormData,
): Promise<CreateIssueState> {
  const { userId } = await requireUser();

  const sp = str(formData, "storyPoints");
  let createdKey: string;
  try {
    const { project } = await getProjectForUser(projectKey, userId);
    const input = {
      typeId: str(formData, "typeId"),
      summary: str(formData, "summary"),
      description: str(formData, "description"),
      priority: str(formData, "priority"),
      parentId: str(formData, "parentId"),
      assigneeId: str(formData, "assigneeId"),
      storyPoints: sp !== undefined ? Number(sp) : undefined,
      labels: parseLabels(formData),
      customFields: parseCustomFields(formData, project.customFields ?? []),
    };
    const issue = await createIssue(projectKey, input, userId);
    createdKey = issue.key;
  } catch (err) {
    if (isAppError(err)) {
      return {
        error: err.message,
        fieldErrors: err.field ? { [err.field]: err.message } : undefined,
      };
    }
    console.error("[createIssueModalAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }

  // อัปเดต cache ของหน้าโปรเจกต์ (บอร์ด/ภาพรวม/backlog) ที่อยู่ใต้ modal
  revalidatePath(`/projects/${projectKey}`, "layout");
  return { ok: true, createdKey };
}

/** config ที่ฟอร์มสร้างงานต้องใช้ (โหลดตอนเปิด modal / เปลี่ยนโปรเจกต์) */
export type NewIssueMeta = {
  issueTypes: IssueTypeOption[];
  members: PickerOption[];
  parents: PickerOption[];
  customFields: CustomFieldView[];
};

/**
 * ดึง config ของโปรเจกต์สำหรับฟอร์มสร้างงานใน modal.
 * คืน { error } ถ้าไม่มีสิทธิ์สร้างงาน (Viewer) หรือเข้าถึงโปรเจกต์ไม่ได้.
 */
export async function getNewIssueMeta(
  projectKey: string,
): Promise<{ meta?: NewIssueMeta; error?: string }> {
  const { userId } = await requireUser();
  try {
    const { project, role } = await getProjectForUser(projectKey, userId);
    if (!can(role, "issue:write")) {
      return { error: "คุณไม่มีสิทธิ์สร้างงานในโปรเจกต์นี้" };
    }
    const issues = await listIssuesForProject(projectKey, userId);
    const members = await getMemberOptions(project);

    const levelByType = new Map(
      project.issueTypes.map((t) => [t._id.toString(), t.level]),
    );
    const parents = issues
      .filter((i) => (levelByType.get(i.typeId.toString()) ?? 0) >= 2)
      .map((i) => ({ id: i._id.toString(), label: `${i.key} · ${i.summary}` }));

    const issueTypes = project.issueTypes.map((t) => ({
      id: t._id.toString(),
      name: t.name,
      icon: t.icon,
    }));

    const customFields: CustomFieldView[] = [...(project.customFields ?? [])]
      .sort((a, b) => a.order - b.order)
      .map((f) => ({
        id: f._id.toString(),
        name: f.name,
        type: f.type,
        required: f.required,
        options: f.options.map((o) => ({
          id: o._id.toString(),
          label: o.label,
        })),
      }));

    return { meta: { issueTypes, members, parents, customFields } };
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[getNewIssueMeta]", err);
    return { error: "โหลดข้อมูลโปรเจกต์ไม่สำเร็จ" };
  }
}

export async function updateIssueAction(
  projectKey: string,
  issueKey: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId } = await requireUser();

  const sp = str(formData, "storyPoints");
  try {
    const { project } = await getProjectForUser(projectKey, userId);
    const input = {
      typeId: str(formData, "typeId"),
      summary: str(formData, "summary"),
      description: str(formData, "description"),
      priority: str(formData, "priority"),
      assigneeId: str(formData, "assigneeId") ?? null,
      storyPoints: sp !== undefined ? Number(sp) : null,
      labels: parseLabels(formData),
      // input type=date อยู่ในฟอร์มเสมอ → ว่าง = ผู้ใช้ตั้งใจล้างค่า
      startDate: str(formData, "startDate") ?? null,
      dueDate: str(formData, "dueDate") ?? null,
      customFields: parseCustomFields(formData, project.customFields ?? []),
      version: Number(formData.get("version")),
    };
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

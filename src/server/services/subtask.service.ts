import { Types } from "mongoose";

import { connectDB } from "@/server/db/connect";
import { Issue, type IIssue, type IProject } from "@/server/models";
import { errors } from "@/server/errors/AppError";
import { ISSUE_LEVEL } from "@/lib/constants";
import { getProjectForUser } from "./project.service";
import { createIssue } from "./issue.service";
import { transitionIssue } from "./transition.service";

/** มุมมองงานย่อยแบบเบา ๆ สำหรับ checklist บนหน้างานหลัก (D3) */
export interface SubtaskView {
  key: string;
  summary: string;
  done: boolean;
  typeIcon: string;
  statusName: string;
}

/** แปลง issue → SubtaskView โดยใช้ config ของ project (icon/status) */
export function toSubtaskView(issue: IIssue, project: IProject): SubtaskView {
  const type = project.issueTypes.find(
    (t) => t._id.toString() === issue.typeId.toString(),
  );
  const status = project.workflow.statuses.find(
    (s) => s._id.toString() === issue.statusId.toString(),
  );
  return {
    key: issue.key,
    summary: issue.summary,
    done: issue.statusCategory === "DONE",
    typeIcon: type?.icon ?? "🔧",
    statusName: status?.name ?? "",
  };
}

/** งานหลักแบบย่อ — ใช้โชว์ที่หัวงานย่อยว่ามันห้อยอยู่ใต้ใคร */
export interface ParentRef {
  key: string;
  summary: string;
  typeIcon: string;
}

/**
 * งานหลักของ issue นี้ (ถ้ามี) — ที่ผ่านมาความสัมพันธ์ parent/child มองเห็นได้
 * ทางเดียวคือจากงานหลักลงมา เปิดงานย่อยขึ้นมาเองแล้วไม่รู้ว่าเป็นลูกของงานไหน
 */
export async function getParentRef(
  parentId: Types.ObjectId | null | undefined,
  project: IProject,
): Promise<ParentRef | null> {
  if (!parentId) return null;
  await connectDB();
  const parent = await Issue.findOne({ _id: parentId, deletedAt: null })
    .select("key summary typeId")
    .lean<Pick<IIssue, "key" | "summary" | "typeId">>();
  if (!parent) return null;
  const type = project.issueTypes.find(
    (t) => t._id.toString() === parent.typeId.toString(),
  );
  return {
    key: parent.key,
    summary: parent.summary,
    typeIcon: type?.icon ?? "🔧",
  };
}

/** งานย่อยทั้งหมดของงานหลัก เรียงตาม rank/สร้างก่อน (project โหลดมาแล้วจากหน้า) */
export async function listSubtasks(
  parentId: Types.ObjectId,
  project: IProject,
): Promise<SubtaskView[]> {
  await connectDB();
  const children = await Issue.find({ parentId, deletedAt: null })
    .sort({ rank: 1, createdAt: 1 })
    .lean<IIssue[]>();
  return children.map((c) => toSubtaskView(c, project));
}

/** สร้างงานย่อยใต้งานหลัก (ชนิด Subtask + parent = งานหลัก) — ผ่าน createIssue (hierarchy/perm) */
export async function createSubtask(
  projectKey: string,
  parentKey: string,
  summary: string,
  userId: string,
): Promise<SubtaskView> {
  const { project } = await getProjectForUser(projectKey, userId);
  const subtaskType = project.issueTypes.find(
    (t) => t.level === ISSUE_LEVEL.SUBTASK,
  );
  if (!subtaskType) {
    throw errors.unprocessable("โปรเจกต์นี้ไม่มีชนิดงานย่อย (Subtask)");
  }

  await connectDB();
  const parent = await Issue.findOne({
    key: parentKey.toUpperCase(),
    projectId: project._id,
    deletedAt: null,
  })
    .select("_id")
    .lean<{ _id: Types.ObjectId }>();
  if (!parent) throw errors.notFound("ไม่พบงานหลัก");

  const issue = await createIssue(
    projectKey,
    {
      typeId: subtaskType._id.toString(),
      summary,
      parentId: parent._id.toString(),
    },
    userId,
  );
  return toSubtaskView(issue, project);
}

/** ติ๊ก done/undone งานย่อย = ย้ายไปสถานะ DONE แรก / TODO แรก (ผ่าน transitionIssue, BR-003/008) */
export async function toggleSubtask(
  projectKey: string,
  subtaskKey: string,
  done: boolean,
  userId: string,
): Promise<SubtaskView> {
  const { project } = await getProjectForUser(projectKey, userId);
  const target = project.workflow.statuses.find((s) =>
    done ? s.category === "DONE" : s.category === "TODO",
  );
  if (!target) {
    throw errors.unprocessable("ไม่พบสถานะปลายทางใน workflow");
  }
  const issue = await transitionIssue(
    subtaskKey,
    target._id.toString(),
    userId,
  );
  return toSubtaskView(issue, project);
}

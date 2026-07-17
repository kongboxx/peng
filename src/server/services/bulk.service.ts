import { Types } from "mongoose";

import { Issue, type IIssue, type IProject } from "@/server/models";
import { errors } from "@/server/errors/AppError";
import { requirePermission } from "@/server/auth/rbac";
import { bulkUpdateSchema } from "@/server/validation/bulk.schema";
import { getProjectForUser } from "./project.service";
import { recordActivity } from "./activity.service";

/** patch ที่ส่งกลับให้บอร์ด sync การ์ดที่เปลี่ยน (เฉพาะ field ที่แก้ + version ใหม่) */
export interface BulkPatch {
  key: string;
  assigneeId: string | null;
  priority: string;
  labels: string[];
  version: number;
}

function assertAssigneeIsMember(
  project: IProject,
  assigneeId: string | null | undefined,
): void {
  if (!assigneeId) return;
  const ok = project.members.some((m) => m.userId.toString() === assigneeId);
  if (!ok) {
    throw errors.unprocessable(
      "ผู้รับผิดชอบต้องเป็นสมาชิกของโปรเจกต์",
      "assigneeId",
    );
  }
}

/**
 * แก้ไขหลายงานพร้อมกัน (FR bulk edit) — set ผู้รับผิดชอบ/ความสำคัญ + เพิ่มป้าย.
 * ตรวจสิทธิ์ครั้งเดียวต่อโปรเจกต์ แล้ว apply ให้ทุก issue ที่เป็นของโปรเจกต์นี้.
 * ไม่ผ่าน optimistic-lock รายตัว (bulk = ตั้งใจเขียนทับ field ที่เลือก).
 */
export async function bulkUpdateIssues(
  projectKey: string,
  input: unknown,
  userId: string,
): Promise<BulkPatch[]> {
  const { issueKeys, changes } = bulkUpdateSchema.parse(input);
  const { project, role } = await getProjectForUser(projectKey, userId);
  requirePermission(role, "issue:write");
  assertAssigneeIsMember(project, changes.assigneeId);

  const keys = issueKeys.map((k) => k.toUpperCase());

  // เอาเฉพาะงานที่อยู่ในโปรเจกต์นี้จริง (กันแก้ข้ามโปรเจกต์)
  const targets = await Issue.find({
    projectId: project._id,
    key: { $in: keys },
    deletedAt: null,
  }).lean<IIssue[]>();
  if (targets.length === 0) throw errors.notFound("ไม่พบงานที่เลือก");

  const $set: Record<string, unknown> = {};
  if (changes.assigneeId !== undefined) {
    $set.assigneeId =
      changes.assigneeId === null
        ? null
        : new Types.ObjectId(changes.assigneeId);
  }
  if (changes.priority !== undefined) $set.priority = changes.priority;

  const update: Record<string, unknown> = { $inc: { version: 1 } };
  if (Object.keys($set).length > 0) update.$set = $set;
  if (changes.addLabels?.length) {
    update.$addToSet = { labels: { $each: changes.addLabels } };
  }

  const ids = targets.map((t) => t._id);
  await Issue.updateMany(
    { _id: { $in: ids }, deletedAt: null },
    update as Record<string, unknown>,
  );

  // activity log ต่องาน (FR-016) — best-effort, ไม่ให้ log fail ทำ bulk พัง
  const actor = userId;
  for (const before of targets) {
    if (changes.assigneeId !== undefined) {
      const from = before.assigneeId ? before.assigneeId.toString() : null;
      const to = changes.assigneeId;
      if (from !== to) {
        void recordActivity({
          issueId: before._id,
          projectId: project._id,
          actorId: actor,
          action: "updated",
          field: "assigneeId",
          from,
          to,
        }).catch((err) => console.error("[bulkUpdate] activity log", err));
      }
    }
    if (
      changes.priority !== undefined &&
      before.priority !== changes.priority
    ) {
      void recordActivity({
        issueId: before._id,
        projectId: project._id,
        actorId: actor,
        action: "updated",
        field: "priority",
        from: before.priority,
        to: changes.priority,
      }).catch((err) => console.error("[bulkUpdate] activity log", err));
    }
  }

  const updated = await Issue.find({ _id: { $in: ids } })
    .select("key assigneeId priority labels version")
    .lean<
      Pick<IIssue, "key" | "assigneeId" | "priority" | "labels" | "version">[]
    >();

  return updated.map((u) => ({
    key: u.key,
    assigneeId: u.assigneeId ? u.assigneeId.toString() : null,
    priority: u.priority,
    labels: u.labels ?? [],
    version: u.version,
  }));
}

import mongoose, { Types } from "mongoose";

import { connectDB } from "@/server/db/connect";
import { Issue, Project, type IIssue, type IProject } from "@/server/models";
import { errors } from "@/server/errors/AppError";
import { getProjectRole, requirePermission } from "@/server/auth/rbac";
import { recordStatusChange } from "./activity.service";
import { notifyForTransition } from "./notification.service";
import {
  isTransitionAllowed,
  resolveTransitionEffect,
} from "./transition.rules";
import { rankBetween } from "./rank.service";

/** โหลด project ของ issue + role ของ user */
async function resolveProjectRole(issue: IIssue, userId: string) {
  const project = await Project.findById(issue.projectId).lean<IProject>();
  if (!project) throw errors.notFound("ไม่พบโปรเจกต์ของงานนี้");
  const role = getProjectRole(
    project.members.map((m) => ({ userId: m.userId.toString(), role: m.role })),
    userId,
  );
  if (!role) throw errors.forbidden("คุณไม่ได้เป็นสมาชิกของโปรเจกต์นี้");
  return { project, role };
}

function findStatus(project: IProject, statusId: string) {
  return project.workflow.statuses.find((s) => s._id.toString() === statusId);
}

/**
 * ย้าย status ของ issue ผ่าน workflow transition (US-003, FR-004/005/006).
 * - ตรวจสิทธิ์ issue:transition (BR-008)
 * - ตรวจว่ามี transition จาก status ปัจจุบัน → target (BR-003) ไม่งั้น 403
 * - เข้าหมวด Done → เซ็ต resolution (BR-006); ออกจาก Done → ล้าง resolution
 * - อัปเดต issue + เขียน statusHistory + activityLog ใน transaction เดียว
 * - optimistic lock ถ้าส่ง expectedVersion มา (BR-011)
 */
export async function transitionIssue(
  issueKey: string,
  toStatusId: string,
  userId: string,
  opts: {
    expectedVersion?: number;
    resolution?: string;
    /** ลากบนบอร์ดข้ามคอลัมน์ + จัดลำดับตำแหน่งพร้อมกัน (Jira-style) — rank เพื่อนบ้านปลายทาง */
    prevRank?: string | null;
    nextRank?: string | null;
  } = {},
): Promise<IIssue> {
  if (!Types.ObjectId.isValid(toStatusId)) {
    throw errors.validation("รหัสสถานะไม่ถูกต้อง", "toStatusId");
  }
  await connectDB();

  const issue = await Issue.findOne({
    key: issueKey.toUpperCase(),
    deletedAt: null,
  }).lean<IIssue>();
  if (!issue) throw errors.notFound("ไม่พบงาน (issue) นี้");

  const { project, role } = await resolveProjectRole(issue, userId);
  requirePermission(role, "issue:transition");

  const fromStatusId = issue.statusId.toString();

  // ย้ายไปสถานะเดิม → no-op (กันการลากปล่อยในคอลัมน์เดิม)
  if (fromStatusId === toStatusId) return issue;

  const toStatus = findStatus(project, toStatusId);
  if (!toStatus) {
    throw errors.unprocessable("ไม่พบสถานะปลายทางใน workflow", "toStatusId");
  }
  const fromStatus = findStatus(project, fromStatusId);

  // BR-003: ต้องมี transition ที่อนุญาตจาก status ปัจจุบัน → ปลายทาง
  const allowed = isTransitionAllowed(
    project.workflow.transitions.map((t) => ({
      fromStatusId: t.fromStatusId ? t.fromStatusId.toString() : null,
      toStatusId: t.toStatusId.toString(),
    })),
    fromStatusId,
    toStatusId,
  );
  if (!allowed) {
    throw errors.forbidden(
      `ไม่สามารถย้าย "${fromStatus?.name ?? "?"}" ไป "${toStatus.name}" ได้`,
    );
  }

  // BR-006: resolution ตอนเข้า/ออก Done
  const effect = resolveTransitionEffect(toStatus.category, opts.resolution);
  const set: Record<string, unknown> = {
    statusId: toStatus._id,
    statusCategory: toStatus.category,
    resolution: effect.resolution,
    resolvedAt: effect.resolvedAt,
  };

  // จัดลำดับตำแหน่งในคอลัมน์ปลายทางพร้อมกับย้ายสถานะ (ลากบนบอร์ดแบบ Jira).
  // rank เพื่อนบ้านไม่ valid (prev ≥ next) → ข้าม ไม่ให้ทั้ง transition ล้ม
  if (opts.prevRank !== undefined || opts.nextRank !== undefined) {
    try {
      set.rank = rankBetween(opts.prevRank ?? null, opts.nextRank ?? null);
    } catch {
      /* คง rank เดิม */
    }
  }

  const filter: Record<string, unknown> = {
    _id: issue._id,
    deletedAt: null,
  };
  if (opts.expectedVersion !== undefined) {
    filter.version = opts.expectedVersion;
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const res = await Issue.updateOne(
        filter,
        { $set: set, $inc: { version: 1 } },
        { session },
      );
      if (res.matchedCount === 0) {
        throw errors.conflict(
          "ข้อมูลถูกแก้ไขโดยผู้อื่นไปแล้ว กรุณาโหลดใหม่แล้วลองอีกครั้ง",
        );
      }
      await recordStatusChange(
        {
          issueId: issue._id,
          projectId: project._id,
          actorId: userId,
          fromStatusId: issue.statusId,
          toStatusId: toStatus._id,
          fromName: fromStatus?.name ?? null,
          toName: toStatus.name,
        },
        session,
      );
    });
  } finally {
    await session.endSession();
  }

  // แจ้งเตือน watcher ว่าสถานะเปลี่ยน (นอก transaction — best-effort, FR-015)
  await notifyForTransition({
    target: {
      issueId: issue._id,
      projectId: project._id,
      issueKey: issue.key,
      projectKey: project.key,
      actorId: new Types.ObjectId(userId),
    },
    watchers: issue.watchers ?? [],
    toName: toStatus.name,
  });

  const updated = await Issue.findById(issue._id).lean<IIssue>();
  return updated!;
}

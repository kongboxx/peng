import { Types, type ClientSession } from "mongoose";

import {
  StatusHistory,
  ActivityLog,
  User,
  type IActivityLog,
  type ActivityAction,
} from "@/server/models";

type Id = Types.ObjectId | string;

function oid(id: Id): Types.ObjectId {
  return typeof id === "string" ? new Types.ObjectId(id) : id;
}

/** บันทึก 1 event ลง activityLog (ใช้ร่วมกับ session เมื่ออยู่ใน transaction) */
export async function recordActivity(
  entry: {
    issueId: Id;
    projectId: Id;
    actorId: Id;
    action: ActivityAction;
    field?: string | null;
    from?: string | null;
    to?: string | null;
  },
  session?: ClientSession,
): Promise<void> {
  await ActivityLog.create(
    [
      {
        issueId: oid(entry.issueId),
        projectId: oid(entry.projectId),
        actorId: oid(entry.actorId),
        action: entry.action,
        field: entry.field ?? null,
        from: entry.from ?? null,
        to: entry.to ?? null,
        createdAt: new Date(),
      },
    ],
    session ? { session } : undefined,
  );
}

/** บันทึกการเปลี่ยน status ลงทั้ง statusHistory + activityLog (ใน transaction) */
export async function recordStatusChange(
  entry: {
    issueId: Id;
    projectId: Id;
    actorId: Id;
    fromStatusId?: Id | null;
    toStatusId: Id;
    fromName?: string | null;
    toName?: string | null;
  },
  session: ClientSession,
): Promise<void> {
  await StatusHistory.create(
    [
      {
        issueId: oid(entry.issueId),
        projectId: oid(entry.projectId),
        actorId: oid(entry.actorId),
        fromStatusId: entry.fromStatusId ? oid(entry.fromStatusId) : null,
        toStatusId: oid(entry.toStatusId),
        changedAt: new Date(),
      },
    ],
    { session },
  );

  await recordActivity(
    {
      issueId: entry.issueId,
      projectId: entry.projectId,
      actorId: entry.actorId,
      action: "transition",
      field: "status",
      from: entry.fromName ?? null,
      to: entry.toName ?? null,
    },
    session,
  );
}

/** ประวัติกิจกรรมของ issue (ล่าสุดก่อน) — ใช้ใน activity tab (US-009) */
export async function listActivityForIssue(
  issueId: Id,
  limit = 100,
): Promise<IActivityLog[]> {
  return ActivityLog.find({ issueId: oid(issueId) })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean<IActivityLog[]>();
}

export interface ActivityView {
  _id: string;
  actorName: string;
  action: ActivityAction;
  field: string | null;
  from: string | null;
  to: string | null;
  createdAt: string;
}

/** activity ของ issue พร้อม denormalize ชื่อผู้กระทำ (สำหรับ activity tab, T5.5) */
export async function listActivityViewForIssue(
  issueId: Id,
  limit = 100,
): Promise<ActivityView[]> {
  const logs = await listActivityForIssue(issueId, limit);
  const actorIds = [...new Set(logs.map((l) => l.actorId.toString()))];
  const users =
    actorIds.length > 0
      ? await User.find({ _id: { $in: actorIds } })
          .select("email name")
          .lean()
      : [];
  const names = new Map(
    users.map((u) => [u._id.toString(), u.name ?? u.email ?? "ผู้ใช้"]),
  );
  return logs.map((l) => ({
    _id: l._id.toString(),
    actorName: names.get(l.actorId.toString()) ?? "ผู้ใช้",
    action: l.action,
    field: l.field ?? null,
    from: l.from ?? null,
    to: l.to ?? null,
    createdAt: l.createdAt.toISOString(),
  }));
}

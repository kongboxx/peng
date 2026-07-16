import { Types } from "mongoose";

import { connectDB } from "@/server/db/connect";
import {
  Notification,
  User,
  type INotification,
  type NotificationType,
} from "@/server/models";

type Oid = Types.ObjectId;

export interface NotificationView {
  _id: string;
  type: NotificationType;
  message: string;
  link: string;
  read: boolean;
  createdAt: string;
}

interface FanoutTarget {
  issueId: Oid;
  projectId: Oid;
  issueKey: string;
  projectKey: string;
  actorId: Oid;
}

function issueLink(projectKey: string, issueKey: string): string {
  return `/projects/${projectKey}/issues/${issueKey}`;
}

async function actorName(actorId: Oid): Promise<string> {
  const u = await User.findById(actorId).select("email name").lean();
  return u?.name ?? u?.email ?? "มีคนหนึ่ง";
}

/** สร้าง notification หลายรายการทีเดียว (best-effort — ไม่ throw ให้ flow หลักพัง) */
async function insert(
  docs: Omit<INotification, "_id" | "read" | "createdAt">[],
): Promise<void> {
  if (docs.length === 0) return;
  try {
    await Notification.insertMany(
      docs.map((d) => ({ ...d, read: false, createdAt: new Date() })),
      { ordered: false },
    );
  } catch (err) {
    console.error("[notification] insert failed", err);
  }
}

/**
 * แจ้งเตือนเมื่อมีคอมเมนต์ใหม่:
 * - ผู้ถูก mention → type "mention"
 * - watcher เดิม (ที่ไม่ใช่ผู้ถูก mention/ผู้เขียน) → type "comment"
 */
export async function notifyForComment(params: {
  target: FanoutTarget;
  mentions: Oid[];
  watchers: Oid[];
}): Promise<void> {
  const { target, mentions, watchers } = params;
  const actor = target.actorId.toString();
  const name = await actorName(target.actorId);
  const link = issueLink(target.projectKey, target.issueKey);

  const mentionIds = new Set(mentions.map((m) => m.toString()));
  const recipients = new Map<string, NotificationType>();

  for (const m of mentionIds) {
    if (m !== actor) recipients.set(m, "mention");
  }
  for (const w of watchers.map((x) => x.toString())) {
    if (w !== actor && !recipients.has(w)) recipients.set(w, "comment");
  }

  const docs = [...recipients.entries()].map(([userId, type]) => ({
    userId: new Types.ObjectId(userId),
    issueId: target.issueId,
    projectId: target.projectId,
    actorId: target.actorId,
    type,
    message:
      type === "mention"
        ? `${name} กล่าวถึงคุณใน ${target.issueKey}`
        : `${name} แสดงความคิดเห็นใน ${target.issueKey}`,
    link,
  }));
  await insert(docs);
}

/** แจ้งเตือน watcher เมื่อสถานะเปลี่ยน (ไม่รวมผู้ที่กดเปลี่ยนเอง) */
export async function notifyForTransition(params: {
  target: FanoutTarget;
  watchers: Oid[];
  toName: string;
}): Promise<void> {
  const { target, watchers, toName } = params;
  const actor = target.actorId.toString();
  const name = await actorName(target.actorId);
  const link = issueLink(target.projectKey, target.issueKey);

  const docs = watchers
    .map((w) => w.toString())
    .filter((w, i, arr) => w !== actor && arr.indexOf(w) === i)
    .map((userId) => ({
      userId: new Types.ObjectId(userId),
      issueId: target.issueId,
      projectId: target.projectId,
      actorId: target.actorId,
      type: "transition" as NotificationType,
      message: `${name} เปลี่ยนสถานะ ${target.issueKey} เป็น ${toName}`,
      link,
    }));
  await insert(docs);
}

/** กล่องแจ้งเตือนของ user (ใหม่สุดก่อน) */
export async function listForUser(
  userId: string,
  opts: { limit?: number; unreadOnly?: boolean } = {},
): Promise<NotificationView[]> {
  await connectDB();
  const q: Record<string, unknown> = { userId: new Types.ObjectId(userId) };
  if (opts.unreadOnly) q.read = false;
  const list = await Notification.find(q)
    .sort({ createdAt: -1 })
    .limit(opts.limit ?? 30)
    .lean<INotification[]>();
  return list.map((n) => ({
    _id: n._id.toString(),
    type: n.type,
    message: n.message,
    link: n.link,
    read: n.read,
    createdAt: n.createdAt.toISOString(),
  }));
}

/** จำนวนที่ยังไม่อ่าน (สำหรับ badge) */
export async function unreadCount(userId: string): Promise<number> {
  await connectDB();
  return Notification.countDocuments({
    userId: new Types.ObjectId(userId),
    read: false,
  });
}

/** ทำเครื่องหมายอ่านแล้ว — ระบุ ids หรือทั้งหมด (คืนจำนวนที่อัปเดต) */
export async function markRead(
  userId: string,
  ids?: string[],
): Promise<number> {
  await connectDB();
  const filter: Record<string, unknown> = {
    userId: new Types.ObjectId(userId),
    read: false,
  };
  if (ids && ids.length > 0) {
    filter._id = {
      $in: ids
        .filter((id) => Types.ObjectId.isValid(id))
        .map((id) => new Types.ObjectId(id)),
    };
  }
  const res = await Notification.updateMany(filter, { $set: { read: true } });
  return res.modifiedCount ?? 0;
}

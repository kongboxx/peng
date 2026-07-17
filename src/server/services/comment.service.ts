import { Types } from "mongoose";

import { connectDB } from "@/server/db/connect";
import {
  Comment,
  Issue,
  Project,
  User,
  type IComment,
  type IIssue,
  type IProject,
} from "@/server/models";
import { errors } from "@/server/errors/AppError";
import {
  getProjectRole,
  requirePermission,
  roleAtLeast,
  type ProjectRole,
} from "@/server/auth/rbac";
import {
  createCommentSchema,
  updateCommentSchema,
} from "@/server/validation/comment.schema";
import { REACTION_EMOJIS } from "@/lib/constants";
import { recordActivity } from "./activity.service";
import { notifyForComment } from "./notification.service";

export interface ReactionView {
  emoji: string;
  count: number;
  /** ผู้ใช้ปัจจุบันกด reaction นี้อยู่ไหม */
  mine: boolean;
}

export interface CommentView {
  _id: string;
  authorId: string;
  authorName: string;
  body: string;
  mentions: { id: string; name: string }[];
  reactions: ReactionView[];
  edited: boolean;
  createdAt: string;
  canEdit: boolean;
  canDelete: boolean;
}

/** จัดกลุ่ม reactions → นับต่ออีโมจิ + ทำเครื่องหมายของตัวเอง (เรียงตามชุดที่กำหนด) */
function groupReactions(
  reactions: IComment["reactions"] | undefined,
  userId: string,
): ReactionView[] {
  const list = reactions ?? [];
  return REACTION_EMOJIS.map((emoji) => {
    const forEmoji = list.filter((r) => r.emoji === emoji);
    return {
      emoji,
      count: forEmoji.length,
      mine: forEmoji.some((r) => r.userId.toString() === userId),
    };
  }).filter((r) => r.count > 0);
}

/** โหลด issue + project + role ของ user (guard: ต้องเป็นสมาชิก) */
async function resolveIssue(issueKey: string, userId: string) {
  await connectDB();
  const issue = await Issue.findOne({
    key: issueKey.toUpperCase(),
    deletedAt: null,
  }).lean<IIssue>();
  if (!issue) throw errors.notFound("ไม่พบงาน (issue) นี้");

  const project = await Project.findById(issue.projectId).lean<IProject>();
  if (!project) throw errors.notFound("ไม่พบโปรเจกต์ของงานนี้");

  const role = getProjectRole(
    project.members.map((m) => ({ userId: m.userId.toString(), role: m.role })),
    userId,
  );
  if (!role) throw errors.forbidden("คุณไม่ได้เป็นสมาชิกของโปรเจกต์นี้");
  return { issue, project, role };
}

/** กรอง mentions ให้เหลือเฉพาะ userId ที่เป็นสมาชิกโปรเจกต์จริง (unique) */
function validMentions(
  project: IProject,
  mentions: string[],
): Types.ObjectId[] {
  const memberIds = new Set(project.members.map((m) => m.userId.toString()));
  const seen = new Set<string>();
  const out: Types.ObjectId[] = [];
  for (const id of mentions) {
    if (memberIds.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(new Types.ObjectId(id));
    }
  }
  return out;
}

/** map comment → view + denormalize ชื่อ author/mentions จาก users ที่ preload มา */
function toView(
  c: IComment,
  names: Map<string, string>,
  userId: string,
  role: ProjectRole,
): CommentView {
  const isAuthor = c.authorId.toString() === userId;
  return {
    _id: c._id.toString(),
    authorId: c.authorId.toString(),
    authorName: names.get(c.authorId.toString()) ?? "ผู้ใช้",
    body: c.body,
    mentions: c.mentions.map((m) => ({
      id: m.toString(),
      name: names.get(m.toString()) ?? "ผู้ใช้",
    })),
    reactions: groupReactions(c.reactions, userId),
    edited: !!c.editedAt,
    createdAt: c.createdAt.toISOString(),
    canEdit: isAuthor,
    // ลบได้: เจ้าของ หรือ Manager ขึ้นไป (ดูแลกระทู้)
    canDelete: isAuthor || roleAtLeast(role, "Manager"),
  };
}

/** ชื่อ user (name หรือ email) ของ id ชุดหนึ่ง */
async function loadNames(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const users = await User.find({ _id: { $in: ids } })
    .select("email name")
    .lean();
  return new Map(
    users.map((u) => [u._id.toString(), u.name ?? u.email ?? "ผู้ใช้"]),
  );
}

/** รายการคอมเมนต์ของ issue (เก่า → ใหม่) พร้อมชื่อผู้เขียน/ผู้ถูก mention */
export async function listCommentsForIssue(
  issueKey: string,
  userId: string,
): Promise<CommentView[]> {
  const { issue, role } = await resolveIssue(issueKey, userId);
  const comments = await Comment.find({
    issueId: issue._id,
    deletedAt: null,
  })
    .sort({ createdAt: 1 })
    .lean<IComment[]>();

  const idSet = new Set<string>();
  for (const c of comments) {
    idSet.add(c.authorId.toString());
    for (const m of c.mentions) idSet.add(m.toString());
  }
  const names = await loadNames([...idSet]);
  return comments.map((c) => toView(c, names, userId, role));
}

/** สร้างคอมเมนต์ (comment:write) + auto-watch ผู้เขียน + log activity (FR-014/015) */
export async function createComment(
  issueKey: string,
  input: unknown,
  userId: string,
): Promise<CommentView> {
  const data = createCommentSchema.parse(input);
  const { issue, project, role } = await resolveIssue(issueKey, userId);
  requirePermission(role, "comment:write");

  const mentions = validMentions(project, data.mentions);
  const authorOid = new Types.ObjectId(userId);

  const [created] = await Comment.create([
    {
      issueId: issue._id,
      projectId: project._id,
      authorId: authorOid,
      body: data.body,
      mentions,
    },
  ]);

  // auto-watch: ผู้คอมเมนต์ + ผู้ถูก mention ติดตาม issue นี้ (FR-015)
  await Issue.updateOne(
    { _id: issue._id },
    { $addToSet: { watchers: { $each: [authorOid, ...mentions] } } },
  );

  await recordActivity({
    issueId: issue._id,
    projectId: project._id,
    actorId: authorOid,
    action: "commented",
  });

  // แจ้งเตือน watcher เดิม (issue.watchers = ก่อน addToSet) + ผู้ถูก mention (FR-015)
  await notifyForComment({
    target: {
      issueId: issue._id,
      projectId: project._id,
      issueKey: issue.key,
      projectKey: project.key,
      actorId: authorOid,
    },
    mentions,
    watchers: issue.watchers ?? [],
  });

  const names = await loadNames([userId, ...mentions.map((m) => m.toString())]);
  return toView(created.toObject(), names, userId, role);
}

/** โหลดคอมเมนต์ + project/role (สำหรับ edit/delete) */
async function resolveComment(commentId: string, userId: string) {
  if (!Types.ObjectId.isValid(commentId)) {
    throw errors.validation("รหัสคอมเมนต์ไม่ถูกต้อง", "commentId");
  }
  await connectDB();
  const comment = await Comment.findOne({
    _id: commentId,
    deletedAt: null,
  }).lean<IComment>();
  if (!comment) throw errors.notFound("ไม่พบคอมเมนต์นี้");

  const project = await Project.findById(comment.projectId).lean<IProject>();
  if (!project) throw errors.notFound("ไม่พบโปรเจกต์ของคอมเมนต์นี้");

  const role = getProjectRole(
    project.members.map((m) => ({ userId: m.userId.toString(), role: m.role })),
    userId,
  );
  if (!role) throw errors.forbidden("คุณไม่ได้เป็นสมาชิกของโปรเจกต์นี้");
  return { comment, project, role };
}

/** แก้คอมเมนต์ — เฉพาะเจ้าของ */
export async function updateComment(
  commentId: string,
  input: unknown,
  userId: string,
): Promise<CommentView> {
  const data = updateCommentSchema.parse(input);
  const { comment, project, role } = await resolveComment(commentId, userId);

  if (comment.authorId.toString() !== userId) {
    throw errors.forbidden("แก้ไขได้เฉพาะคอมเมนต์ของตัวเอง");
  }

  const mentions = validMentions(project, data.mentions);
  await Comment.updateOne(
    { _id: comment._id },
    { $set: { body: data.body, mentions, editedAt: new Date() } },
  );
  await Issue.updateOne(
    { _id: comment.issueId },
    { $addToSet: { watchers: { $each: mentions } } },
  );

  const updated = await Comment.findById(comment._id).lean<IComment>();
  const names = await loadNames([userId, ...mentions.map((m) => m.toString())]);
  return toView(updated!, names, userId, role);
}

/** ลบคอมเมนต์ (soft delete) — เจ้าของ หรือ Manager ขึ้นไป */
export async function deleteComment(
  commentId: string,
  userId: string,
): Promise<{ id: string }> {
  const { comment, role } = await resolveComment(commentId, userId);
  const isAuthor = comment.authorId.toString() === userId;
  if (!isAuthor && !roleAtLeast(role, "Manager")) {
    throw errors.forbidden("ไม่มีสิทธิ์ลบคอมเมนต์นี้");
  }
  await Comment.updateOne(
    { _id: comment._id },
    { $set: { deletedAt: new Date() } },
  );
  return { id: comment._id.toString() };
}

/** สลับ reaction (กด/ยกเลิก) ของตัวเองบนคอมเมนต์ — ต้องมีสิทธิ์ comment:write */
export async function toggleReaction(
  commentId: string,
  emoji: string,
  userId: string,
): Promise<CommentView> {
  if (!REACTION_EMOJIS.includes(emoji as (typeof REACTION_EMOJIS)[number])) {
    throw errors.validation("อีโมจินี้ไม่รองรับ", "emoji");
  }
  const { comment, role } = await resolveComment(commentId, userId);
  requirePermission(role, "comment:write");

  const oid = new Types.ObjectId(userId);
  const has = (comment.reactions ?? []).some(
    (r) => r.emoji === emoji && r.userId.toString() === userId,
  );
  await Comment.updateOne(
    { _id: comment._id },
    has
      ? { $pull: { reactions: { emoji, userId: oid } } }
      : { $push: { reactions: { emoji, userId: oid } } },
  );

  const updated = await Comment.findById(comment._id).lean<IComment>();
  const names = await loadNames([
    updated!.authorId.toString(),
    ...updated!.mentions.map((m) => m.toString()),
  ]);
  return toView(updated!, names, userId, role);
}

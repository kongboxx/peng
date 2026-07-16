import mongoose, { Types } from "mongoose";

import { connectDB } from "@/server/db/connect";
import {
  Sprint,
  Issue,
  type ISprint,
  type IIssue,
  type IProject,
} from "@/server/models";
import { errors } from "@/server/errors/AppError";
import { requirePermission } from "@/server/auth/rbac";
import {
  createSprintSchema,
  completeSprintSchema,
} from "@/server/validation/sprint.schema";
import { getProjectForUser } from "./project.service";
import { getOrCreateBoard } from "./board.service";

/** สร้าง sprint ใหม่ (state FUTURE) ผูกกับ board ของ project — ต้องมีสิทธิ์ sprint:manage */
export async function createSprint(
  projectKey: string,
  input: unknown,
  userId: string,
): Promise<ISprint> {
  const data = createSprintSchema.parse(input);
  const { project, role } = await getProjectForUser(projectKey, userId);
  requirePermission(role, "sprint:manage");

  const board = await getOrCreateBoard(project);

  const sprint = await Sprint.create({
    projectId: project._id,
    boardId: board._id,
    name: data.name,
    goal: data.goal ?? null,
    startDate: data.startDate ?? null,
    endDate: data.endDate ?? null,
    state: "FUTURE",
  });
  return sprint.toObject();
}

/** โหลด sprint + project + role (ตรวจสิทธิ์) */
async function resolveSprint(sprintId: string, userId: string) {
  if (!Types.ObjectId.isValid(sprintId)) {
    throw errors.validation("รหัส sprint ไม่ถูกต้อง", "sprintId");
  }
  await connectDB();
  const sprint = await Sprint.findById(sprintId).lean<ISprint>();
  if (!sprint) throw errors.notFound("ไม่พบ sprint นี้");

  const project = await mongoose
    .model<IProject>("Project")
    .findById(sprint.projectId)
    .lean<IProject>();
  if (!project) throw errors.notFound("ไม่พบโปรเจกต์ของ sprint นี้");

  const membership = project.members.find(
    (m) => m.userId.toString() === userId,
  );
  if (!membership) {
    throw errors.forbidden("คุณไม่ได้เป็นสมาชิกของโปรเจกต์นี้");
  }
  return { sprint, project, role: membership.role };
}

/**
 * เริ่ม sprint (FUTURE → ACTIVE). BR-004: 1 board มี active ได้ทีละ 1 sprint.
 * ถ้ามี active อยู่แล้ว → 409 CONFLICT.
 */
export async function startSprint(
  sprintId: string,
  userId: string,
): Promise<ISprint> {
  const { sprint, role } = await resolveSprint(sprintId, userId);
  requirePermission(role, "sprint:manage");

  if (sprint.state === "ACTIVE") return sprint;
  if (sprint.state === "CLOSED") {
    throw errors.unprocessable("sprint นี้ปิดไปแล้ว เริ่มใหม่ไม่ได้");
  }

  const activeExists = await Sprint.findOne({
    boardId: sprint.boardId,
    state: "ACTIVE",
  }).lean<ISprint>();
  if (activeExists) {
    throw errors.conflict(
      "มี sprint ที่กำลัง active อยู่แล้ว ต้องปิดก่อนจึงเริ่มใหม่ได้",
    );
  }

  const updated = await Sprint.findByIdAndUpdate(
    sprint._id,
    {
      $set: {
        state: "ACTIVE",
        startDate: sprint.startDate ?? new Date(),
      },
    },
    { new: true },
  ).lean<ISprint>();
  return updated!;
}

/**
 * ปิด sprint (ACTIVE → CLOSED). BR-009:
 * - งานใน sprint ที่ statusCategory ≠ DONE → ย้ายไป backlog (sprintId=null) หรือ sprint ปลายทาง
 * - snapshot committed/completed points เก็บไว้ทำ velocity
 * ทำใน transaction เดียว.
 */
export async function completeSprint(
  sprintId: string,
  input: unknown,
  userId: string,
): Promise<ISprint> {
  const data = completeSprintSchema.parse(input);
  const { sprint, role } = await resolveSprint(sprintId, userId);
  requirePermission(role, "sprint:manage");

  if (sprint.state !== "ACTIVE") {
    throw errors.unprocessable("ปิดได้เฉพาะ sprint ที่กำลัง active");
  }

  // ปลายทางงานค้าง
  let target: Types.ObjectId | null = null;
  if (data.moveUnfinishedTo !== "backlog") {
    const dest = await Sprint.findById(data.moveUnfinishedTo).lean<ISprint>();
    if (!dest || dest.boardId.toString() !== sprint.boardId.toString()) {
      throw errors.unprocessable(
        "sprint ปลายทางไม่ถูกต้อง",
        "moveUnfinishedTo",
      );
    }
    if (dest.state === "CLOSED") {
      throw errors.unprocessable("ย้ายงานไป sprint ที่ปิดแล้วไม่ได้");
    }
    target = dest._id;
  }

  const issues = await Issue.find({
    sprintId: sprint._id,
    deletedAt: null,
  }).lean<IIssue[]>();

  const committedPoints = issues.reduce((s, i) => s + (i.storyPoints ?? 0), 0);
  const completedPoints = issues
    .filter((i) => i.statusCategory === "DONE")
    .reduce((s, i) => s + (i.storyPoints ?? 0), 0);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      // ย้ายเฉพาะงานที่ยังไม่ Done
      await Issue.updateMany(
        {
          sprintId: sprint._id,
          statusCategory: { $ne: "DONE" },
          deletedAt: null,
        },
        { $set: { sprintId: target } },
        { session },
      );
      await Sprint.updateOne(
        { _id: sprint._id, state: "ACTIVE" },
        {
          $set: {
            state: "CLOSED",
            completedAt: new Date(),
            committedPoints,
            completedPoints,
          },
        },
        { session },
      );
    });
  } finally {
    await session.endSession();
  }

  const updated = await Sprint.findById(sprint._id).lean<ISprint>();
  return updated!;
}

/** sprint ทั้งหมดของ project (ล่าสุดก่อน) */
export async function listSprints(
  projectKey: string,
  userId: string,
): Promise<ISprint[]> {
  const { project } = await getProjectForUser(projectKey, userId);
  return Sprint.find({ projectId: project._id })
    .sort({ createdAt: -1 })
    .lean<ISprint[]>();
}

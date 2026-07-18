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
  updateSprintSchema,
  completeSprintSchema,
  dateRangeOk,
} from "@/server/validation/sprint.schema";
import { getProjectForUser } from "./project.service";
import { getOrCreateBoard } from "./board.service";

/** escape ตัวอักษรพิเศษก่อนใช้ใน regex (ชื่อ sprint ผู้ใช้พิมพ์เองได้) */
function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** ชื่อซ้ำในโปรเจกต์เดียวกันไม่ได้ (ไม่สนตัวพิมพ์เล็ก/ใหญ่) */
async function assertNameAvailable(
  projectId: Types.ObjectId,
  name: string,
  exceptId?: Types.ObjectId,
) {
  const clash = await Sprint.findOne({
    projectId,
    name: { $regex: `^${escapeRegex(name)}$`, $options: "i" },
    ...(exceptId ? { _id: { $ne: exceptId } } : {}),
  }).lean<ISprint>();
  if (clash) {
    throw errors.conflict(`มี sprint ชื่อ "${clash.name}" อยู่แล้ว`, "name");
  }
}

/** สร้าง sprint ใหม่ (state FUTURE) ผูกกับ board ของ project — ต้องมีสิทธิ์ sprint:manage */
export async function createSprint(
  projectKey: string,
  input: unknown,
  userId: string,
): Promise<ISprint> {
  const data = createSprintSchema.parse(input);
  const { project, role } = await getProjectForUser(projectKey, userId);
  requirePermission(role, "sprint:manage");

  await assertNameAvailable(project._id, data.name);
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

/**
 * แก้ไข sprint ที่ยังไม่ปิด (ชื่อ/เป้าหมาย/ช่วงวัน) — ต้องมีสิทธิ์ sprint:manage.
 * ช่วงวันตรวจหลัง merge กับค่าเดิม เพราะผู้ใช้ส่งมาแค่บาง field ได้
 */
export async function updateSprint(
  sprintId: string,
  input: unknown,
  userId: string,
): Promise<ISprint> {
  const data = updateSprintSchema.parse(input);
  const { sprint, role } = await resolveSprint(sprintId, userId);
  requirePermission(role, "sprint:manage");

  if (sprint.state === "CLOSED") {
    throw errors.unprocessable("sprint ที่ปิดแล้วแก้ไขไม่ได้");
  }

  const merged = {
    startDate:
      data.startDate !== undefined
        ? data.startDate
        : (sprint.startDate ?? null),
    endDate:
      data.endDate !== undefined ? data.endDate : (sprint.endDate ?? null),
  };
  if (!dateRangeOk(merged)) {
    throw errors.validation("วันสิ้นสุดต้องไม่มาก่อนวันเริ่ม", "endDate");
  }

  if (data.name !== undefined && data.name !== sprint.name) {
    await assertNameAvailable(sprint.projectId, data.name, sprint._id);
  }

  const set: Record<string, unknown> = { ...merged };
  if (data.name !== undefined) set.name = data.name;
  if (data.goal !== undefined) set.goal = data.goal ?? null;

  const updated = await Sprint.findByIdAndUpdate(
    sprint._id,
    { $set: set },
    { new: true },
  ).lean<ISprint>();
  if (!updated) throw errors.notFound("ไม่พบ sprint นี้");
  return updated;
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

  // เงื่อนไข state อยู่ใน filter + unique index (boardId, state:ACTIVE) กันกดเริ่มพร้อมกัน
  let updated: ISprint | null;
  try {
    updated = await Sprint.findOneAndUpdate(
      { _id: sprint._id, state: "FUTURE" },
      {
        $set: {
          state: "ACTIVE",
          startDate: sprint.startDate ?? new Date(),
        },
      },
      { new: true },
    ).lean<ISprint>();
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      throw errors.conflict(
        "มี sprint ที่กำลัง active อยู่แล้ว ต้องปิดก่อนจึงเริ่มใหม่ได้",
      );
    }
    throw err;
  }
  if (!updated) {
    throw errors.conflict("สถานะ sprint เพิ่งถูกเปลี่ยน กรุณาลองใหม่");
  }
  return updated;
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

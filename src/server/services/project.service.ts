import { Types } from "mongoose";

import { connectDB } from "@/server/db/connect";
import { Project, User, type IProject } from "@/server/models";
import { errors } from "@/server/errors/AppError";
import {
  requirePermission,
  requireProjectPermission,
  getProjectRole,
  type ProjectRole,
  type Membership,
} from "@/server/auth/rbac";
import {
  createProjectSchema,
  updateProjectSchema,
  type CreateProjectInput,
  type UpdateProjectInput,
} from "@/server/validation/project.schema";
import { canGrantRole, isLastAdmin } from "./invitation-logic";
import { projectRoleSchema } from "@/server/validation/invitation.schema";
import { buildProjectConfig } from "./project-defaults";
import { createDefaultBoard } from "./board.service";

interface Actor {
  userId: string;
  orgId: string;
  /** role ระดับ org — MVP: ผู้สร้าง project ต้องเป็น Admin ของ org */
  orgRole?: ProjectRole;
}

/** สร้างโปรเจกต์ใหม่ + workflow/issueTypes default + ตั้งผู้สร้างเป็น Admin (FR-001) */
export async function createProject(
  input: CreateProjectInput,
  actor: Actor,
): Promise<IProject> {
  const data = createProjectSchema.parse(input);

  // สิทธิ์สร้าง project = Admin (B7). MVP: ใช้ org role ของ actor
  requirePermission(actor.orgRole ?? "Admin", "project:create");

  await connectDB();

  const config = buildProjectConfig(data.template);
  const userId = new Types.ObjectId(actor.userId);

  try {
    const project = await Project.create({
      orgId: new Types.ObjectId(actor.orgId),
      key: data.key,
      name: data.name,
      description: data.description,
      leadId: userId,
      members: [{ userId, role: "Admin" }],
      workflow: config.workflow,
      issueTypes: config.issueTypes,
    });
    // สร้าง Kanban board default (T3.3) — ล้มเหลวไม่ควรทำให้สร้าง project พัง
    // (getBoardForProject จะ self-heal สร้างให้ภายหลังถ้ายังไม่มี)
    await createDefaultBoard(project, config.boardType).catch((err) => {
      console.error("[createProject] createDefaultBoard failed", err);
    });
    return project;
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      throw errors.conflict(`มีโปรเจกต์ key "${data.key}" อยู่แล้ว`);
    }
    throw err;
  }
}

/** โปรเจกต์ที่ user เป็นสมาชิก (ยังไม่ถูกลบ) */
export async function listProjectsForUser(userId: string): Promise<IProject[]> {
  await connectDB();
  return Project.find({
    "members.userId": new Types.ObjectId(userId),
    deletedAt: null,
  })
    .sort({ updatedAt: -1 })
    .lean<IProject[]>();
}

/** ดึงโปรเจกต์ตาม key — ต้องเป็นสมาชิก (project:view) ไม่งั้น 403/404 */
export async function getProjectForUser(
  key: string,
  userId: string,
): Promise<{ project: IProject; role: ProjectRole }> {
  await connectDB();
  const project = await Project.findOne({
    key: key.toUpperCase(),
    deletedAt: null,
  }).lean<IProject>();
  if (!project) throw errors.notFound("ไม่พบโปรเจกต์นี้");

  const role = getProjectRole(
    project.members.map((m) => ({
      userId: m.userId.toString(),
      role: m.role,
    })),
    userId,
  );
  if (!role) throw errors.forbidden("คุณไม่ได้เป็นสมาชิกของโปรเจกต์นี้");

  return { project, role };
}

/** ตัวเลือกสมาชิก (สำหรับ dropdown assignee) — โหลด email/name มาแสดง */
export async function getMemberOptions(
  project: IProject,
): Promise<{ id: string; label: string }[]> {
  const ids = project.members.map((m) => m.userId);
  const users = await User.find({ _id: { $in: ids } })
    .select("email name")
    .lean();
  const byId = new Map(users.map((u) => [u._id.toString(), u]));
  return project.members.map((m) => {
    const u = byId.get(m.userId.toString());
    const name = u?.name ?? u?.email ?? m.userId.toString();
    return { id: m.userId.toString(), label: `${name} (${m.role})` };
  });
}

/** ทำเนียบสมาชิก id → ชื่อ + รูป (สำหรับ @mention / แสดง avatar) */
export async function getMemberDirectory(
  project: IProject,
): Promise<{ id: string; name: string; image: string | null }[]> {
  const ids = project.members.map((m) => m.userId);
  const users = await User.find({ _id: { $in: ids } })
    .select("email name image")
    .lean();
  const byId = new Map(users.map((u) => [u._id.toString(), u]));
  return project.members.map((m) => {
    const u = byId.get(m.userId.toString());
    return {
      id: m.userId.toString(),
      name: u?.name ?? u?.email ?? m.userId.toString(),
      image: u?.image ?? null,
    };
  });
}

/** แก้ตั้งค่าโปรเจกต์ (name/description) — Admin/Manager (project:updateSettings) */
export async function updateProject(
  key: string,
  input: UpdateProjectInput,
  userId: string,
): Promise<IProject> {
  const data = updateProjectSchema.parse(input);
  const { project } = await getProjectForUser(key, userId);

  requireProjectPermission(
    project.members.map((m) => ({ userId: m.userId.toString(), role: m.role })),
    userId,
    "project:updateSettings",
  );

  const updated = await Project.findByIdAndUpdate(
    project._id,
    { $set: data },
    { new: true },
  ).lean<IProject>();
  if (!updated) throw errors.notFound("ไม่พบโปรเจกต์นี้");
  return updated;
}

/** helper: ใส่ user เข้า members แบบ atomic เฉพาะเมื่อยังไม่มี — คืน true ถ้าเพิ่งเพิ่ม */
export async function addMemberIfAbsent(
  projectId: Types.ObjectId,
  userId: string,
  role: ProjectRole,
): Promise<boolean> {
  await connectDB();
  const res = await Project.updateOne(
    { _id: projectId, "members.userId": { $ne: new Types.ObjectId(userId) } },
    { $push: { members: { userId: new Types.ObjectId(userId), role } } },
  );
  return res.modifiedCount > 0;
}

/** helper: members ในรูปแบบ Membership[] (string id) สำหรับ rbac/logic */
function toMemberships(project: IProject): Membership[] {
  return project.members.map((m) => ({
    userId: m.userId.toString(),
    role: m.role,
  }));
}

/**
 * เงื่อนไข mongo: ยังเหลือ Admin มากกว่า 1 คนใน members ปัจจุบัน (ตอนเขียนจริง ไม่ใช่ snapshot ตอนอ่าน)
 * ใช้เป็น guard ใน updateOne filter กันไม่ให้ 2 request ที่แข่งกัน demote/remove Admin คนละคน
 * ผ่าน pre-check พร้อมกันจาก snapshot เดียวกัน แล้วเขียนสำเร็จทั้งคู่จนเหลือ Admin ศูนย์คน
 */
const moreThanOneAdminExpr = {
  $expr: {
    $gt: [
      {
        $size: {
          $filter: {
            input: "$members",
            cond: { $eq: ["$$this.role", "Admin"] },
          },
        },
      },
      1,
    ],
  },
} as const;

/** แยกสาเหตุ matchedCount === 0: สมาชิกถูกลบไปแล้ว (concurrently) เทียบกับ guard บล็อกไว้ */
async function memberStillExists(
  projectId: IProject["_id"],
  targetUserId: string,
): Promise<boolean> {
  const current = await Project.findById(projectId).lean<IProject>();
  return (current?.members ?? []).some(
    (m) => m.userId.toString() === targetUserId,
  );
}

/** เปลี่ยนบทบาทสมาชิก — Admin/Manager, ให้ Admin ได้เฉพาะ Admin, กัน Admin คนสุดท้าย */
export async function updateProjectMemberRole(
  projectKey: string,
  targetUserId: string,
  role: unknown,
  actorId: string,
): Promise<void> {
  const newRole = projectRoleSchema.parse(role);
  const { project, role: actorRole } = await getProjectForUser(
    projectKey,
    actorId,
  );
  requirePermission(actorRole, "member:assignRole");
  if (!canGrantRole(actorRole, newRole)) {
    throw errors.forbidden("เฉพาะ Admin เท่านั้นที่กำหนดบทบาท Admin ได้");
  }

  const members = toMemberships(project);
  const targetRole = getProjectRole(members, targetUserId);
  if (targetRole === null) {
    throw errors.notFound("ไม่พบสมาชิกนี้ในโปรเจกต์");
  }
  if (newRole !== "Admin" && isLastAdmin(members, targetUserId)) {
    throw errors.conflict("ต้องมี Admin อย่างน้อย 1 คน");
  }

  await connectDB();

  // demote จาก Admin เป็นอย่างอื่น = ต้อง guard ที่ write-time ด้วย (pre-check เช็คแค่ snapshot ตอนอ่าน)
  const isDemotingAdmin = targetRole === "Admin" && newRole !== "Admin";
  const filter: Record<string, unknown> = {
    _id: project._id,
    "members.userId": new Types.ObjectId(targetUserId),
    ...(isDemotingAdmin ? moreThanOneAdminExpr : {}),
  };

  const res = await Project.updateOne(filter, {
    $set: { "members.$.role": newRole },
  });

  if (res.matchedCount === 0) {
    if (
      isDemotingAdmin &&
      (await memberStillExists(project._id, targetUserId))
    ) {
      // สมาชิกยังอยู่ แต่ guard บล็อกไว้เพราะเหลือ Admin คนสุดท้าย (แข่งกับ request อื่น)
      throw errors.conflict("ต้องมี Admin อย่างน้อย 1 คน");
    }
    // สมาชิกถูกลบออกจากโปรเจกต์ไปแล้วระหว่างที่ request นี้ทำงาน
    throw errors.notFound("ไม่พบสมาชิกนี้ในโปรเจกต์");
  }
}

/** เอาสมาชิกออก — Admin/Manager, กัน Admin คนสุดท้าย */
export async function removeProjectMember(
  projectKey: string,
  targetUserId: string,
  actorId: string,
): Promise<void> {
  const { project, role: actorRole } = await getProjectForUser(
    projectKey,
    actorId,
  );
  requirePermission(actorRole, "member:assignRole");

  const members = toMemberships(project);
  const targetRole = getProjectRole(members, targetUserId);
  if (targetRole === null) {
    throw errors.notFound("ไม่พบสมาชิกนี้ในโปรเจกต์");
  }
  if (isLastAdmin(members, targetUserId)) {
    throw errors.conflict("ต้องมี Admin อย่างน้อย 1 คน");
  }

  await connectDB();

  // ลบ Admin ออก = ต้อง guard ที่ write-time ด้วย (pre-check เช็คแค่ snapshot ตอนอ่าน)
  const isRemovingAdmin = targetRole === "Admin";
  const filter: Record<string, unknown> = {
    _id: project._id,
    "members.userId": new Types.ObjectId(targetUserId),
    ...(isRemovingAdmin ? moreThanOneAdminExpr : {}),
  };

  const res = await Project.updateOne(filter, {
    $pull: { members: { userId: new Types.ObjectId(targetUserId) } },
  });

  if (res.matchedCount === 0) {
    if (
      isRemovingAdmin &&
      (await memberStillExists(project._id, targetUserId))
    ) {
      // สมาชิกยังอยู่ แต่ guard บล็อกไว้เพราะเหลือ Admin คนสุดท้าย (แข่งกับ request อื่น)
      throw errors.conflict("ต้องมี Admin อย่างน้อย 1 คน");
    }
    // สมาชิกถูกลบออกจากโปรเจกต์ไปแล้วระหว่างที่ request นี้ทำงาน
    throw errors.notFound("ไม่พบสมาชิกนี้ในโปรเจกต์");
  }
}

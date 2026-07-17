import { Types } from "mongoose";

import { connectDB } from "@/server/db/connect";
import { Project, User, type IProject } from "@/server/models";
import { errors } from "@/server/errors/AppError";
import {
  requirePermission,
  requireProjectPermission,
  getProjectRole,
  type ProjectRole,
} from "@/server/auth/rbac";
import {
  createProjectSchema,
  updateProjectSchema,
  type CreateProjectInput,
  type UpdateProjectInput,
} from "@/server/validation/project.schema";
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

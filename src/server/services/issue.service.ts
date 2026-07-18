import { Types } from "mongoose";

import { connectDB } from "@/server/db/connect";
import {
  Counter,
  Issue,
  Project,
  type IIssue,
  type IProject,
} from "@/server/models";
import { errors } from "@/server/errors/AppError";
import {
  getProjectRole,
  requirePermission,
  type ProjectRole,
} from "@/server/auth/rbac";
import {
  createIssueSchema,
  updateIssueSchema,
} from "@/server/validation/issue.schema";
import { sanitizeRichText } from "@/server/lib/richText";
import { ISSUE_LEVEL } from "@/lib/constants";
import { getProjectForUser } from "./project.service";
import { checkHierarchy } from "./hierarchy";
import { recordActivity } from "./activity.service";
import { rankForAppend } from "./rank.service";
import { validateCustomFields, formatCustomFieldValue } from "./custom-fields";

/** ออก issue key แบบ atomic (BR-001) — กันชนแม้ concurrent create */
export async function nextIssueKey(projectKey: string): Promise<string> {
  const key = projectKey.toUpperCase();
  const counter = await Counter.findByIdAndUpdate(
    key,
    { $inc: { seq: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return `${key}-${counter!.seq}`;
}

function levelOfType(project: IProject, typeId: string): number | null {
  const t = project.issueTypes.find((it) => it._id.toString() === typeId);
  return t ? t.level : null;
}

/**
 * ตรวจ hierarchy (BR-002 / US-002) — ใช้กติกา pure จาก checkHierarchy
 * แล้วเติมส่วนที่ต้องแตะ DB (หา parent + level ของมัน)
 */
async function validateHierarchy(
  project: IProject,
  typeId: string,
  parentId: string | null | undefined,
): Promise<void> {
  const level = levelOfType(project, typeId);
  if (level === null) {
    throw errors.unprocessable(
      "ประเภทงานไม่ถูกต้องสำหรับโปรเจกต์นี้",
      "typeId",
    );
  }

  let parentLevel: number | null = null;
  if (parentId) {
    const parent = await Issue.findOne({
      _id: parentId,
      projectId: project._id,
      deletedAt: null,
    }).lean<IIssue>();
    if (!parent) {
      throw errors.unprocessable("ไม่พบงานหลัก (parent) ที่เลือก", "parentId");
    }
    parentLevel = levelOfType(project, parent.typeId.toString());
    if (parentLevel === null) {
      throw errors.unprocessable("ประเภทของงานหลักไม่ถูกต้อง", "parentId");
    }
  }

  switch (checkHierarchy(level, parentLevel)) {
    case "epic-no-parent":
      throw errors.unprocessable("Epic ไม่สามารถมี parent ได้", "parentId");
    case "subtask-needs-parent":
      throw errors.unprocessable(
        "Subtask ต้องอยู่ภายใต้งานหลัก (เลือก parent)",
        "parentId",
      );
    case "bad-level":
      throw errors.unprocessable(
        "ลำดับชั้นงานไม่ถูกต้อง (เช่น Subtask ต้องอยู่ใต้ Story/Task/Bug เท่านั้น)",
        "parentId",
      );
  }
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

/** สถานะเริ่มต้นของ workflow (transition จาก null) หรือ status แรกตาม order */
function initialStatus(project: IProject) {
  const initial = project.workflow.transitions.find(
    (t) => t.fromStatusId === null,
  );
  const statusId =
    initial?.toStatusId ??
    [...project.workflow.statuses].sort((a, b) => a.order - b.order)[0]?._id;
  const status = project.workflow.statuses.find((s) => s._id.equals(statusId));
  if (!status) {
    throw errors.internal("โปรเจกต์นี้ไม่มี workflow status");
  }
  return status;
}

export async function createIssue(
  projectKey: string,
  input: unknown,
  userId: string,
): Promise<IIssue> {
  const data = createIssueSchema.parse(input);
  const { project, role } = await getProjectForUser(projectKey, userId);
  requirePermission(role, "issue:write");

  await validateHierarchy(project, data.typeId, data.parentId);
  assertAssigneeIsMember(project, data.assigneeId);

  const customFields = validateCustomFields(
    project.customFields ?? [],
    data.customFields,
    { partial: false },
  );

  const status = initialStatus(project);
  const key = await nextIssueKey(project.key);

  // rank ต่อท้าย backlog (FR-022) — หา rank มากสุดใน project แล้ว append
  const last = await Issue.findOne({ projectId: project._id, deletedAt: null })
    .sort({ rank: -1 })
    .select("rank")
    .lean<{ rank?: string }>();
  const rank = rankForAppend(last?.rank ?? null);

  const issue = await Issue.create({
    projectId: project._id,
    key,
    typeId: new Types.ObjectId(data.typeId),
    summary: data.summary,
    description: sanitizeRichText(data.description),
    statusId: status._id,
    statusCategory: status.category,
    priority: data.priority,
    assigneeId: data.assigneeId ? new Types.ObjectId(data.assigneeId) : null,
    reporterId: new Types.ObjectId(userId),
    parentId: data.parentId ? new Types.ObjectId(data.parentId) : null,
    storyPoints: data.storyPoints ?? null,
    labels: data.labels ?? [],
    customFields,
    rank,
    version: 0,
  });

  // activity log (FR-016) — best-effort, ไม่ทำให้สร้าง issue พังถ้า log fail
  await recordActivity({
    issueId: issue._id,
    projectId: project._id,
    actorId: userId,
    action: "created",
    to: issue.summary,
  }).catch((err) => console.error("[createIssue] activity log failed", err));

  return issue.toObject();
}

/**
 * ติดตาม/เลิกติดตาม issue ของตัวเอง (FR-015) — สมาชิกทุก role ทำได้
 * (ไม่ผ่าน optimistic lock/version เพราะไม่ใช่การแก้เนื้องาน).
 */
export async function setWatching(
  issueKey: string,
  userId: string,
  watch: boolean,
): Promise<{ watching: boolean; count: number }> {
  await connectDB();
  const issue = await Issue.findOne({
    key: issueKey.toUpperCase(),
    deletedAt: null,
  }).lean<IIssue>();
  if (!issue) throw errors.notFound("ไม่พบงาน (issue) นี้");
  // guard: ต้องเป็นสมาชิกโปรเจกต์ (role ใดก็ได้)
  await resolveProjectRole(issue, userId);

  const oid = new Types.ObjectId(userId);
  await Issue.updateOne(
    { _id: issue._id },
    watch ? { $addToSet: { watchers: oid } } : { $pull: { watchers: oid } },
  );
  const updated = await Issue.findById(issue._id)
    .select("watchers")
    .lean<{ watchers: Types.ObjectId[] }>();
  const watchers = updated?.watchers ?? [];
  return {
    watching: watchers.some((w) => w.toString() === userId),
    count: watchers.length,
  };
}

/** โหลด project ของ issue + role ของ user (ใช้ตอน update/get) */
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

export async function getIssueForUser(
  issueKey: string,
  userId: string,
): Promise<{ issue: IIssue; role: ProjectRole }> {
  await connectDB();
  const issue = await Issue.findOne({
    key: issueKey.toUpperCase(),
    deletedAt: null,
  }).lean<IIssue>();
  if (!issue) throw errors.notFound("ไม่พบงาน (issue) นี้");
  const { role } = await resolveProjectRole(issue, userId);
  return { issue, role };
}

export async function listIssuesForProject(
  projectKey: string,
  userId: string,
): Promise<IIssue[]> {
  const { project } = await getProjectForUser(projectKey, userId);
  return Issue.find({ projectId: project._id, deletedAt: null })
    .sort({ createdAt: -1 })
    .lean<IIssue[]>();
}

/**
 * แก้ไข issue + optimistic locking (BR-011).
 * client ส่ง version ที่เห็น → ถ้าไม่ตรง (มีคนแก้ก่อน) คืน 409 CONFLICT.
 */
export async function updateIssue(
  issueKey: string,
  input: unknown,
  userId: string,
): Promise<IIssue> {
  const data = updateIssueSchema.parse(input);
  await connectDB();

  const current = await Issue.findOne({
    key: issueKey.toUpperCase(),
    deletedAt: null,
  }).lean<IIssue>();
  if (!current) throw errors.notFound("ไม่พบงาน (issue) นี้");

  const { project, role } = await resolveProjectRole(current, userId);
  requirePermission(role, "issue:write");

  // ตรวจ hierarchy ใหม่เมื่อเปลี่ยน parent "หรือ" เปลี่ยนประเภทงาน — การเปลี่ยน
  // ประเภทก็เปลี่ยน level ได้ (เช่น Task → Subtask) จึงต้องตรวจกับ parent ที่มี
  // อยู่จริงตอนนี้ ไม่ใช่ตรวจเฉพาะตอนที่ client ส่ง parentId มาด้วย
  if (data.parentId !== undefined || data.typeId !== undefined) {
    const nextTypeId = data.typeId ?? current.typeId.toString();
    const nextParentId =
      data.parentId !== undefined
        ? data.parentId
        : (current.parentId?.toString() ?? null);
    await validateHierarchy(project, nextTypeId, nextParentId);

    // ถ้างานนี้มีลูกอยู่ ห้ามลดชั้นตัวเองลงไปเป็น Subtask — ลูกจะกลายเป็น
    // Subtask ใต้ Subtask ซึ่งผิดกติกา แต่ validateHierarchy มองแค่ขาขึ้นหา
    // parent จึงจับกรณีนี้ไม่ได้ ต้องเช็กขาลงเอง
    if (data.typeId && data.typeId !== current.typeId.toString()) {
      const nextLevel = levelOfType(project, nextTypeId);
      if (nextLevel === ISSUE_LEVEL.SUBTASK) {
        const childCount = await Issue.countDocuments({
          parentId: current._id,
          deletedAt: null,
        });
        if (childCount > 0) {
          throw errors.unprocessable(
            "งานนี้มีงานย่อยอยู่ จึงเปลี่ยนเป็นชนิดงานย่อยไม่ได้",
            "typeId",
          );
        }
      }
    }
  }
  assertAssigneeIsMember(project, data.assigneeId);

  const { version, customFields: rawCustomFields, ...rest } = data;
  // sanitize rich-text ก่อนเก็บ (กัน XSS จาก client ที่ยิง HTML ตรง ๆ)
  if (rest.description !== undefined) {
    rest.description = sanitizeRichText(rest.description);
  }
  const $set: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rest)) {
    if (v === undefined) continue;
    if (k === "assigneeId" || k === "parentId") {
      $set[k] = v === null ? null : new Types.ObjectId(v as string);
    } else if (k === "typeId") {
      $set[k] = new Types.ObjectId(v as string);
    } else {
      $set[k] = v;
    }
  }

  // custom fields — validate + เขียนแบบ dotted path เพื่อไม่ทับทั้ง bag
  let normalizedCF: Record<string, unknown> | null = null;
  if (rawCustomFields !== undefined) {
    normalizedCF = validateCustomFields(
      project.customFields ?? [],
      rawCustomFields,
      { partial: true },
    );
    for (const [k, v] of Object.entries(normalizedCF)) {
      $set[`customFields.${k}`] = v;
    }
  }

  const res = await Issue.updateOne(
    { _id: current._id, version, deletedAt: null },
    { $set, $inc: { version: 1 } },
  );

  if (res.matchedCount === 0) {
    // มีอยู่จริง (เช็คด้านบนแล้ว) แต่ version ไม่ตรง → มีคนแก้ก่อน
    throw errors.conflict(
      "ข้อมูลถูกแก้ไขโดยผู้อื่นไปแล้ว กรุณาโหลดใหม่แล้วลองอีกครั้ง",
    );
  }

  // activity log ต่อ field ที่เปลี่ยนจริง (FR-016) — best-effort
  const asStr = (v: unknown) =>
    v === null || v === undefined ? null : String(v);
  for (const [field, value] of Object.entries($set)) {
    if (field.startsWith("customFields.")) continue; // จัดการแยกด้านล่าง
    const before = asStr(
      (current as unknown as Record<string, unknown>)[field],
    );
    const after = asStr(value);
    if (before === after) continue;
    await recordActivity({
      issueId: current._id,
      projectId: project._id,
      actorId: userId,
      action: "updated",
      field,
      from: before,
      to: after,
    }).catch((err) => console.error("[updateIssue] activity log failed", err));
  }

  // activity ต่อ custom field ที่เปลี่ยน — ใช้ชื่อฟิลด์ + label ที่อ่านง่าย
  if (normalizedCF) {
    const defById = new Map(
      (project.customFields ?? []).map((d) => [d._id.toString(), d]),
    );
    const prev = (current.customFields ?? {}) as Record<string, unknown>;
    for (const [k, v] of Object.entries(normalizedCF)) {
      const def = defById.get(k);
      if (!def) continue;
      const before = formatCustomFieldValue(def, prev[k]);
      const after = formatCustomFieldValue(def, v);
      if (before === after) continue;
      await recordActivity({
        issueId: current._id,
        projectId: project._id,
        actorId: userId,
        action: "updated",
        field: def.name,
        from: before,
        to: after,
      }).catch((err) =>
        console.error("[updateIssue] cf activity log failed", err),
      );
    }
  }

  const updated = await Issue.findById(current._id).lean<IIssue>();
  return updated!;
}

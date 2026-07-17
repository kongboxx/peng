import { Types } from "mongoose";

import { connectDB } from "@/server/db/connect";
import {
  Issue,
  Project,
  User,
  type IIssue,
  type IProject,
} from "@/server/models";
import {
  STATUS_CATEGORIES,
  PRIORITIES,
  type StatusCategory,
  type Priority,
} from "@/lib/constants";

export interface SearchResult {
  key: string;
  summary: string;
  projectKey: string;
  projectName: string;
  typeIcon: string;
  statusCategory: string;
}

/** escape อักขระพิเศษของ regex เพื่อให้ค้นด้วยข้อความดิบได้ปลอดภัย */
function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

type ProjectLite = Pick<IProject, "_id" | "key" | "name" | "issueTypes">;

/**
 * ค้นหางาน (issue) ข้ามทุกโปรเจกต์ที่ user เป็นสมาชิก (FR — global search).
 * จับคู่แบบ substring กับ key หรือ summary (case-insensitive) เรียงตามแก้ไขล่าสุด.
 */
export async function searchIssues(
  userId: string,
  query: string,
  limit = 8,
): Promise<SearchResult[]> {
  const q = query.trim();
  if (!q) return [];

  await connectDB();

  const projects = await Project.find({
    "members.userId": new Types.ObjectId(userId),
    deletedAt: null,
  })
    .select("key name issueTypes")
    .lean<ProjectLite[]>();
  if (projects.length === 0) return [];

  const projectMap = new Map(projects.map((p) => [p._id.toString(), p]));
  const projectIds = projects.map((p) => p._id);

  const rx = new RegExp(escapeRegex(q), "i");
  const issues = await Issue.find({
    projectId: { $in: projectIds },
    deletedAt: null,
    $or: [{ key: rx }, { summary: rx }],
  })
    .sort({ updatedAt: -1 })
    .limit(limit)
    .lean<IIssue[]>();

  return issues.map((i) => {
    const p = projectMap.get(i.projectId.toString());
    const type = p?.issueTypes.find(
      (t) => t._id.toString() === i.typeId.toString(),
    );
    return {
      key: i.key,
      summary: i.summary,
      projectKey: p?.key ?? "",
      projectName: p?.name ?? "",
      typeIcon: type?.icon ?? "•",
      statusCategory: i.statusCategory,
    };
  });
}

// ─── Advanced search (JQL-ish) ──────────────────────────────────────────────

/** ตัวแทน "ไม่มีผู้รับผิดชอบ" ในตัวกรอง assignee (assigneeId = null) */
export const UNASSIGNED = "unassigned";

/** ตัวกรองค้นหาขั้นสูง — AND ระหว่างหมวด, OR ภายในหมวด (multi-select) */
export interface AdvancedSearchFilters {
  q?: string;
  projectKeys?: string[];
  statusCategories?: StatusCategory[];
  priorities?: Priority[];
  /** userId ของผู้รับผิดชอบ; ใส่ UNASSIGNED เพื่อรวมงานที่ยังไม่มีคนรับ */
  assigneeIds?: string[];
  labels?: string[];
  /** key = field-def id, value = option ids (หรือ "true"/"false" สำหรับ checkbox) */
  customFieldFilters?: Record<string, string[]>;
}

export interface AdvancedSearchRow {
  key: string;
  summary: string;
  projectKey: string;
  projectName: string;
  typeIcon: string;
  typeName: string;
  statusCategory: StatusCategory;
  priority: Priority;
  assigneeId: string | null;
  assigneeName: string | null;
  assigneeImage: string | null;
  labels: string[];
  updatedAt: string;
}

export interface AdvancedSearchResponse {
  rows: AdvancedSearchRow[];
  total: number;
  limited: boolean;
}

/** ตัวเลือกสำหรับแผงตัวกรอง (โปรเจกต์/สมาชิก/ป้าย ที่ user เข้าถึงได้) */
export interface SearchFilterOptions {
  projects: { key: string; name: string }[];
  members: { id: string; name: string; image: string | null }[];
  labels: string[];
  customFields: CustomFieldFilterOption[];
}

/** ฟิลด์กำหนดเองที่กรองได้ (discrete) — รวมข้ามโปรเจกต์ที่ user เป็นสมาชิก */
export interface CustomFieldFilterOption {
  id: string;
  name: string;
  projectKey: string;
  type: "select" | "multiselect" | "checkbox";
  options: { value: string; label: string }[];
}

type ProjectScoped = Pick<
  IProject,
  "_id" | "key" | "name" | "issueTypes" | "members" | "customFields"
>;

/** โปรเจกต์ทั้งหมดที่ user เป็นสมาชิก (ใช้จำกัดสโคปการค้นหา) */
async function memberProjects(userId: string): Promise<ProjectScoped[]> {
  return Project.find({
    "members.userId": new Types.ObjectId(userId),
    deletedAt: null,
  })
    .select("key name issueTypes members customFields")
    .lean<ProjectScoped[]>();
}

/**
 * ค้นหางานขั้นสูงข้ามทุกโปรเจกต์ที่ user เป็นสมาชิก — จำกัดสโคปด้วยสิทธิ์เสมอ
 * แล้วค่อยรวมตัวกรองที่ผู้ใช้เลือก (FR — advanced/global search).
 */
export async function advancedSearchIssues(
  userId: string,
  filters: AdvancedSearchFilters,
  limit = 100,
): Promise<AdvancedSearchResponse> {
  await connectDB();

  const projects = await memberProjects(userId);
  if (projects.length === 0) return { rows: [], total: 0, limited: false };

  const projectMap = new Map(projects.map((p) => [p._id.toString(), p]));

  // จำกัดโปรเจกต์ตามตัวกรอง (ถ้ามี) แต่ยังคงอยู่ในสโคปที่เป็นสมาชิก
  let scoped = projects;
  if (filters.projectKeys?.length) {
    const wanted = new Set(filters.projectKeys.map((k) => k.toUpperCase()));
    scoped = projects.filter((p) => wanted.has(p.key));
    if (scoped.length === 0) return { rows: [], total: 0, limited: false };
  }

  const query: Record<string, unknown> = {
    projectId: { $in: scoped.map((p) => p._id) },
    deletedAt: null,
  };

  const q = filters.q?.trim();
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    query.$or = [{ key: rx }, { summary: rx }];
  }
  if (filters.statusCategories?.length) {
    query.statusCategory = { $in: filters.statusCategories };
  }
  if (filters.priorities?.length) {
    query.priority = { $in: filters.priorities };
  }
  if (filters.labels?.length) {
    query.labels = { $in: filters.labels };
  }
  if (filters.customFieldFilters) {
    // รู้ชนิดฟิลด์จาก def ของโปรเจกต์ในสโคป (checkbox → boolean, อื่น → option id)
    const defById = new Map(
      scoped.flatMap((p) =>
        (p.customFields ?? []).map((f) => [f._id.toString(), f]),
      ),
    );
    for (const [fieldId, rawValues] of Object.entries(
      filters.customFieldFilters,
    )) {
      if (!rawValues.length) continue;
      const def = defById.get(fieldId);
      if (!def) continue;
      const values =
        def.type === "checkbox"
          ? rawValues.map((v) => v === "true")
          : rawValues;
      query[`customFields.${fieldId}`] = { $in: values };
    }
  }
  if (filters.assigneeIds?.length) {
    const wantUnassigned = filters.assigneeIds.includes(UNASSIGNED);
    const ids = filters.assigneeIds
      .filter((a) => a !== UNASSIGNED && Types.ObjectId.isValid(a))
      .map((a) => new Types.ObjectId(a));
    const clauses: Record<string, unknown>[] = [];
    if (ids.length) clauses.push({ assigneeId: { $in: ids } });
    if (wantUnassigned) clauses.push({ assigneeId: null });
    // รวมกับตัวกรอง q (ถ้ามี) แบบ AND — ย้าย $or ของ q ไป $and กันชนกัน
    if (clauses.length) {
      if (query.$or) {
        query.$and = [{ $or: query.$or }, { $or: clauses }];
        delete query.$or;
      } else {
        query.$or = clauses;
      }
    }
  }

  const total = await Issue.countDocuments(query);
  const issues = await Issue.find(query)
    .sort({ updatedAt: -1 })
    .limit(limit)
    .lean<IIssue[]>();

  // โหลดชื่อ/รูปผู้รับผิดชอบที่ปรากฏในผลลัพธ์ (ครั้งเดียว)
  const assigneeIds = [
    ...new Set(
      issues
        .map((i) => i.assigneeId?.toString())
        .filter((x): x is string => Boolean(x)),
    ),
  ];
  const users = assigneeIds.length
    ? await User.find({ _id: { $in: assigneeIds } })
        .select("name email image")
        .lean()
    : [];
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  const rows: AdvancedSearchRow[] = issues.map((i) => {
    const p = projectMap.get(i.projectId.toString());
    const type = p?.issueTypes.find(
      (t) => t._id.toString() === i.typeId.toString(),
    );
    const assigneeId = i.assigneeId?.toString() ?? null;
    const u = assigneeId ? userMap.get(assigneeId) : null;
    return {
      key: i.key,
      summary: i.summary,
      projectKey: p?.key ?? "",
      projectName: p?.name ?? "",
      typeIcon: type?.icon ?? "•",
      typeName: type?.name ?? "",
      statusCategory: i.statusCategory,
      priority: i.priority,
      assigneeId,
      assigneeName: u?.name ?? u?.email ?? null,
      assigneeImage: u?.image ?? null,
      labels: i.labels ?? [],
      updatedAt: i.updatedAt.toISOString(),
    };
  });

  return { rows, total, limited: total > issues.length };
}

/** โหลดตัวเลือกตัวกรอง (โปรเจกต์/สมาชิก/ป้าย) จากสโคปที่ user เข้าถึงได้ */
export async function getSearchFilterOptions(
  userId: string,
): Promise<SearchFilterOptions> {
  await connectDB();

  const projects = await memberProjects(userId);
  if (projects.length === 0) {
    return { projects: [], members: [], labels: [], customFields: [] };
  }

  const projectIds = projects.map((p) => p._id);

  // สมาชิกทุกคนจากทุกโปรเจกต์ (unique) — ใช้ในตัวกรอง assignee
  const memberIds = [
    ...new Set(
      projects.flatMap((p) => p.members.map((m) => m.userId.toString())),
    ),
  ];
  const users = await User.find({ _id: { $in: memberIds } })
    .select("name email image")
    .lean();
  const members = users
    .map((u) => ({
      id: u._id.toString(),
      name: u.name ?? u.email ?? u._id.toString(),
      image: u.image ?? null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  // ป้ายที่ใช้จริงในงานที่ยังไม่ถูกลบ (distinct)
  const rawLabels = (await Issue.distinct("labels", {
    projectId: { $in: projectIds },
    deletedAt: null,
  })) as string[];
  const labels = rawLabels.filter(Boolean).sort((a, b) => a.localeCompare(b));

  const FILTERABLE = new Set(["select", "multiselect", "checkbox"]);
  const customFields: CustomFieldFilterOption[] = projects.flatMap((p) =>
    [...(p.customFields ?? [])]
      .filter((f) => FILTERABLE.has(f.type))
      .sort((a, b) => a.order - b.order)
      .map((f) => ({
        id: f._id.toString(),
        name: f.name,
        projectKey: p.key,
        type: f.type as "select" | "multiselect" | "checkbox",
        options:
          f.type === "checkbox"
            ? [
                { value: "true", label: "ใช่" },
                { value: "false", label: "ไม่ใช่" },
              ]
            : f.options.map((o) => ({
                value: o._id.toString(),
                label: o.label,
              })),
      })),
  );

  return {
    projects: projects
      .map((p) => ({ key: p.key, name: p.name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    members,
    labels,
    customFields,
  };
}

/** ค่าคงที่สำหรับ dropdown ฝั่ง client (สถานะ/ความสำคัญ) */
export const SEARCH_STATUS_OPTIONS = STATUS_CATEGORIES;
export const SEARCH_PRIORITY_OPTIONS = PRIORITIES;

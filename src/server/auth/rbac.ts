import { errors } from "@/server/errors/AppError";

/**
 * RBAC — สิทธิ์ต่อ project (spec B7). Pure module.
 * role เก็บเป็นชื่อ enum ตรงใน project.members (MVP; refine จาก roleId).
 * role hierarchy: Admin > Manager > Member > Viewer.
 */
export const PROJECT_ROLES = ["Admin", "Manager", "Member", "Viewer"] as const;
export type ProjectRole = (typeof PROJECT_ROLES)[number];

const ROLE_RANK: Record<ProjectRole, number> = {
  Viewer: 1,
  Member: 2,
  Manager: 3,
  Admin: 4,
};

/** action ทั้งหมดที่คุมสิทธิ์ (ตรงกับ Permission Matrix B7) */
export type Action =
  | "project:view"
  | "project:create"
  | "project:updateSettings"
  | "project:delete"
  | "workflow:manage"
  | "issue:write"
  | "issue:delete"
  | "issue:transition"
  | "backlog:rank"
  | "sprint:manage"
  | "issue:estimate"
  | "comment:write"
  | "member:assignRole"
  | "org:manage";

/** source of truth: action → role ที่ทำได้ (คัดจากตาราง B7) */
const PERMISSIONS: Record<Action, readonly ProjectRole[]> = {
  "project:view": ["Admin", "Manager", "Member", "Viewer"],
  "project:create": ["Admin"],
  "project:updateSettings": ["Admin", "Manager"],
  "project:delete": ["Admin"],
  "workflow:manage": ["Admin", "Manager"],
  "issue:write": ["Admin", "Manager", "Member"],
  "issue:delete": ["Admin", "Manager"],
  "issue:transition": ["Admin", "Manager", "Member"],
  "backlog:rank": ["Admin", "Manager", "Member"],
  "sprint:manage": ["Admin", "Manager"],
  "issue:estimate": ["Admin", "Manager", "Member"],
  "comment:write": ["Admin", "Manager", "Member"],
  "member:assignRole": ["Admin", "Manager"],
  "org:manage": ["Admin"],
};

export interface Membership {
  userId: string;
  role: ProjectRole;
}

/** หา role ของ user ใน project (null = ไม่ใช่สมาชิก) */
export function getProjectRole(
  members: readonly Membership[],
  userId: string,
): ProjectRole | null {
  return members.find((m) => m.userId === userId)?.role ?? null;
}

/** role ปัจจุบัน >= role ขั้นต่ำ ตาม hierarchy หรือไม่ */
export function roleAtLeast(
  role: ProjectRole | null,
  min: ProjectRole,
): boolean {
  return role !== null && ROLE_RANK[role] >= ROLE_RANK[min];
}

/** role นี้ทำ action นี้ได้ไหม (null = ไม่ได้) */
export function can(role: ProjectRole | null, action: Action): boolean {
  return role !== null && PERMISSIONS[action].includes(role);
}

/** guard: ไม่มีสิทธิ์ทำ action → throw 403 (BR-008) */
export function requirePermission(
  role: ProjectRole | null,
  action: Action,
): void {
  if (!can(role, action)) {
    throw errors.forbidden("คุณไม่มีสิทธิ์ทำรายการนี้ในโปรเจกต์นี้");
  }
}

/** guard: role ต่ำกว่าขั้นต่ำ → throw 403 */
export function requireRoleAtLeast(
  role: ProjectRole | null,
  min: ProjectRole,
): void {
  if (!roleAtLeast(role, min)) {
    throw errors.forbidden("คุณไม่มีสิทธิ์ทำรายการนี้ในโปรเจกต์นี้");
  }
}

/** สะดวก: resolve role จาก members แล้ว guard action ในขั้นตอนเดียว */
export function requireProjectPermission(
  members: readonly Membership[],
  userId: string,
  action: Action,
): ProjectRole {
  const role = getProjectRole(members, userId);
  requirePermission(role, action);
  return role as ProjectRole;
}

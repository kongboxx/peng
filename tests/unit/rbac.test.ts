import { describe, it, expect } from "vitest";
import {
  can,
  roleAtLeast,
  getProjectRole,
  requirePermission,
  requireProjectPermission,
  type Membership,
} from "@/server/auth/rbac";
import { isAppError } from "@/server/errors/AppError";

describe("rbac permission matrix (spec B7)", () => {
  it("Viewer = read-only ล้วน (OQ-8)", () => {
    expect(can("Viewer", "project:view")).toBe(true);
    expect(can("Viewer", "issue:write")).toBe(false);
    expect(can("Viewer", "issue:transition")).toBe(false);
    expect(can("Viewer", "comment:write")).toBe(false);
  });

  it("Member สร้าง/ย้าย issue ได้ แต่ลบ/จัด workflow/sprint ไม่ได้", () => {
    expect(can("Member", "issue:write")).toBe(true);
    expect(can("Member", "issue:transition")).toBe(true);
    expect(can("Member", "backlog:rank")).toBe(true);
    expect(can("Member", "issue:delete")).toBe(false);
    expect(can("Member", "workflow:manage")).toBe(false);
    expect(can("Member", "sprint:manage")).toBe(false);
    expect(can("Member", "project:updateSettings")).toBe(false);
  });

  it("Manager จัดการ sprint/workflow/settings ได้ แต่สร้าง/ลบ project ไม่ได้", () => {
    expect(can("Manager", "sprint:manage")).toBe(true);
    expect(can("Manager", "workflow:manage")).toBe(true);
    expect(can("Manager", "issue:delete")).toBe(true);
    expect(can("Manager", "project:create")).toBe(false);
    expect(can("Manager", "project:delete")).toBe(false);
    expect(can("Manager", "org:manage")).toBe(false);
  });

  it("Admin ทำได้ทุก action", () => {
    for (const action of [
      "project:create",
      "project:delete",
      "workflow:manage",
      "org:manage",
      "member:assignRole",
    ] as const) {
      expect(can("Admin", action)).toBe(true);
    }
  });

  it("null role (ไม่ใช่สมาชิก) ทำอะไรไม่ได้เลย", () => {
    expect(can(null, "project:view")).toBe(false);
  });
});

describe("rbac hierarchy & guards", () => {
  it("roleAtLeast เทียบตาม Admin>Manager>Member>Viewer", () => {
    expect(roleAtLeast("Admin", "Manager")).toBe(true);
    expect(roleAtLeast("Member", "Manager")).toBe(false);
    expect(roleAtLeast("Manager", "Manager")).toBe(true);
    expect(roleAtLeast(null, "Viewer")).toBe(false);
  });

  it("getProjectRole หา role จาก members", () => {
    const members: Membership[] = [
      { userId: "u1", role: "Admin" },
      { userId: "u2", role: "Viewer" },
    ];
    expect(getProjectRole(members, "u2")).toBe("Viewer");
    expect(getProjectRole(members, "ghost")).toBeNull();
  });

  it("requirePermission โยน 403 เมื่อไม่มีสิทธิ์", () => {
    try {
      requirePermission("Viewer", "issue:write");
      expect.unreachable("ควร throw");
    } catch (err) {
      expect(isAppError(err)).toBe(true);
      if (isAppError(err)) expect(err.httpStatus).toBe(403);
    }
  });

  it("requireProjectPermission คืน role เมื่อผ่าน", () => {
    const members: Membership[] = [{ userId: "u1", role: "Manager" }];
    expect(requireProjectPermission(members, "u1", "sprint:manage")).toBe(
      "Manager",
    );
  });
});

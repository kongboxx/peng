import { describe, it, expect } from "vitest";
import {
  INVITE_TTL_DAYS,
  normalizeEmail,
  generateInviteToken,
  expiryFromNow,
  isInvitationClaimable,
  canGrantRole,
  isLastAdmin,
} from "@/server/services/invitation-logic";
import type { Membership } from "@/server/auth/rbac";

describe("INVITE_TTL_DAYS", () => {
  it("อายุคำเชิญ 14 วันตามที่ตกลงไว้", () => {
    expect(INVITE_TTL_DAYS).toBe(14);
  });
});

describe("normalizeEmail", () => {
  it("lowercase + trim", () => {
    expect(normalizeEmail("  Foo@Bar.COM ")).toBe("foo@bar.com");
  });
});

describe("generateInviteToken", () => {
  it("hex 64 ตัว และไม่ซ้ำกัน", () => {
    const a = generateInviteToken();
    const b = generateInviteToken();
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(b);
  });
});

describe("expiryFromNow", () => {
  it("บวกวันตามจำนวนที่ให้", () => {
    const now = new Date("2026-07-18T00:00:00.000Z");
    expect(expiryFromNow(14, now).toISOString()).toBe(
      "2026-08-01T00:00:00.000Z",
    );
  });
});

describe("isInvitationClaimable", () => {
  const now = new Date("2026-07-18T00:00:00.000Z");
  const future = new Date("2026-07-20T00:00:00.000Z");
  const past = new Date("2026-07-01T00:00:00.000Z");
  it("pending + ยังไม่หมดอายุ = true", () => {
    expect(isInvitationClaimable("pending", future, now)).toBe(true);
  });
  it("pending + หมดอายุ = false", () => {
    expect(isInvitationClaimable("pending", past, now)).toBe(false);
  });
  it("accepted/revoked = false", () => {
    expect(isInvitationClaimable("accepted", future, now)).toBe(false);
    expect(isInvitationClaimable("revoked", future, now)).toBe(false);
  });
});

describe("canGrantRole", () => {
  it("Admin ให้ได้ทุกบทบาท", () => {
    expect(canGrantRole("Admin", "Admin")).toBe(true);
    expect(canGrantRole("Admin", "Viewer")).toBe(true);
  });
  it("Manager ให้ Admin ไม่ได้ แต่บทบาทอื่นได้", () => {
    expect(canGrantRole("Manager", "Admin")).toBe(false);
    expect(canGrantRole("Manager", "Member")).toBe(true);
  });
});

describe("isLastAdmin", () => {
  const members: Membership[] = [
    { userId: "a", role: "Admin" },
    { userId: "b", role: "Member" },
  ];
  it("Admin คนเดียว = true", () => {
    expect(isLastAdmin(members, "a")).toBe(true);
  });
  it("ไม่ใช่ Admin = false", () => {
    expect(isLastAdmin(members, "b")).toBe(false);
  });
  it("มี Admin หลายคน = false", () => {
    const two: Membership[] = [
      { userId: "a", role: "Admin" },
      { userId: "c", role: "Admin" },
    ];
    expect(isLastAdmin(two, "a")).toBe(false);
  });
  it("ไม่พบ userId = false", () => {
    expect(isLastAdmin(members, "ghost")).toBe(false);
  });
});

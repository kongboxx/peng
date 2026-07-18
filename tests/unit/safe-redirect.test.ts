import { describe, it, expect } from "vitest";
import { isSafeRedirectPath, safeRedirectTarget } from "@/lib/safe-redirect";

describe("isSafeRedirectPath - ปฏิเสธ", () => {
  it("string ว่าง = false", () => {
    expect(isSafeRedirectPath("")).toBe(false);
  });

  it("ไม่ใช่ string = false", () => {
    expect(isSafeRedirectPath(null)).toBe(false);
    expect(isSafeRedirectPath(undefined)).toBe(false);
    expect(isSafeRedirectPath(42)).toBe(false);
    expect(isSafeRedirectPath({ path: "/dashboard" })).toBe(false);
  });

  it("ไม่ขึ้นต้นด้วย / = false", () => {
    expect(isSafeRedirectPath("dashboard")).toBe(false);
  });

  it("protocol-relative URL ('//evil.com') = false", () => {
    expect(isSafeRedirectPath("//evil.com")).toBe(false);
  });

  it("protocol-relative URL ซ้อน ('///evil.com') = false", () => {
    expect(isSafeRedirectPath("///evil.com")).toBe(false);
  });

  it("backslash แทน forward slash ('/\\evil.com') = false", () => {
    expect(isSafeRedirectPath("/\\evil.com")).toBe(false);
  });

  it("absolute URL ('https://evil.com') = false", () => {
    expect(isSafeRedirectPath("https://evil.com")).toBe(false);
  });

  it("javascript: scheme ตรงๆ = false", () => {
    expect(isSafeRedirectPath("javascript:alert(1)")).toBe(false);
  });

  it("javascript: scheme แฝงหลัง / กับช่องว่าง = false", () => {
    expect(isSafeRedirectPath("/ javascript:alert(1)")).toBe(false);
  });

  it("แทรก tab ระหว่าง / กับ // ('/\\t//evil.com') = false", () => {
    expect(isSafeRedirectPath("/\t//evil.com")).toBe(false);
  });

  it("แทรก LF ระหว่าง / กับ // ('/\\n//evil.com') = false", () => {
    expect(isSafeRedirectPath("/\n//evil.com")).toBe(false);
  });

  it("แทรก CR ระหว่าง / กับ // ('/\\r//evil.com') = false", () => {
    expect(isSafeRedirectPath("/\r//evil.com")).toBe(false);
  });

  it("control character แทรกอยู่กลาง path อื่นๆ = false", () => {
    expect(isSafeRedirectPath("/dashboard\x00/evil")).toBe(false);
  });

  it("control character (DEL) ต่อท้าย path = false", () => {
    expect(isSafeRedirectPath("/dashboard\x7f")).toBe(false);
  });
});

describe("isSafeRedirectPath - ยอมรับ", () => {
  it("relative path ปกติ = true", () => {
    expect(isSafeRedirectPath("/dashboard")).toBe(true);
  });

  it("relative path มี segment ต่อ = true", () => {
    expect(isSafeRedirectPath("/invite/abc123")).toBe(true);
  });

  it("path พร้อม query string = true", () => {
    expect(isSafeRedirectPath("/dashboard?tab=settings")).toBe(true);
  });

  it("path พร้อม fragment = true", () => {
    expect(isSafeRedirectPath("/dashboard#section")).toBe(true);
  });

  it("path มี percent-encoded segment = true", () => {
    expect(isSafeRedirectPath("/search?q=%E0%B8%81")).toBe(true);
  });
});

describe("safeRedirectTarget", () => {
  it("คืนค่า path เดิมถ้าปลอดภัย", () => {
    expect(safeRedirectTarget("/invite/abc123")).toBe("/invite/abc123");
  });

  it("คืน /dashboard ถ้าเป็น null", () => {
    expect(safeRedirectTarget(null)).toBe("/dashboard");
  });

  it("คืน /dashboard ถ้าเป็น protocol-relative URL", () => {
    expect(safeRedirectTarget("//evil.com")).toBe("/dashboard");
  });

  it("คืน /dashboard ถ้ามี control character แทรก ('/\\t//evil.com')", () => {
    expect(safeRedirectTarget("/\t//evil.com")).toBe("/dashboard");
  });

  it("คืน /dashboard ถ้าไม่ขึ้นต้นด้วย /", () => {
    expect(safeRedirectTarget("dashboard")).toBe("/dashboard");
  });
});

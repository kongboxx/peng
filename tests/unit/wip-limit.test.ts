import { describe, it, expect } from "vitest";
import { normalizeWipLimit } from "@/lib/wip";

describe("normalizeWipLimit", () => {
  it("คืนค่าเดิมเมื่อเป็นจำนวนเต็มบวก", () => {
    expect(normalizeWipLimit(5)).toBe(5);
    expect(normalizeWipLimit(1)).toBe(1);
  });

  it("คืน null เมื่อไม่ได้ตั้งลิมิต (null)", () => {
    expect(normalizeWipLimit(null)).toBeNull();
  });

  it("คืน null เมื่อ <= 0", () => {
    expect(normalizeWipLimit(0)).toBeNull();
    expect(normalizeWipLimit(-3)).toBeNull();
  });

  it("คืน null เมื่อไม่ใช่จำนวนเต็ม", () => {
    expect(normalizeWipLimit(2.5)).toBeNull();
  });
});

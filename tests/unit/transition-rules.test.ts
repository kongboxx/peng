import { describe, it, expect } from "vitest";
import {
  isTransitionAllowed,
  resolveTransitionEffect,
  type TransitionRule,
} from "@/server/services/transition.rules";

// workflow ตัวอย่าง: (initial)→todo, todo→doing, doing→done, done→doing
const rules: TransitionRule[] = [
  { fromStatusId: null, toStatusId: "todo" },
  { fromStatusId: "todo", toStatusId: "doing" },
  { fromStatusId: "doing", toStatusId: "done" },
  { fromStatusId: "done", toStatusId: "doing" },
];

describe("isTransitionAllowed (BR-003)", () => {
  it("อนุญาตเมื่อมี edge ตรงจาก→ปลายทาง", () => {
    expect(isTransitionAllowed(rules, "todo", "doing")).toBe(true);
    expect(isTransitionAllowed(rules, "doing", "done")).toBe(true);
    expect(isTransitionAllowed(rules, "done", "doing")).toBe(true);
  });

  it("ปฏิเสธเมื่อไม่มี edge (ข้ามขั้น/ย้อนผิดทาง)", () => {
    expect(isTransitionAllowed(rules, "todo", "done")).toBe(false);
    expect(isTransitionAllowed(rules, "doing", "todo")).toBe(false);
  });

  it("transition เริ่มต้น (from=null) ไม่ถือเป็นการย้ายจากสถานะจริง", () => {
    // ไม่มีใครย้าย 'จาก null' ได้ — from=null ใช้เฉพาะตอนสร้างงาน
    expect(isTransitionAllowed(rules, "todo", "todo")).toBe(false);
  });
});

describe("resolveTransitionEffect (BR-006)", () => {
  const now = new Date("2026-07-17T00:00:00Z");

  it("เข้าหมวด DONE → เซ็ต resolution + resolvedAt", () => {
    const e = resolveTransitionEffect("DONE", undefined, now);
    expect(e.resolution).toBe("Done");
    expect(e.resolvedAt).toEqual(now);
  });

  it("เข้าหมวด DONE พร้อม resolution กำหนดเอง", () => {
    expect(resolveTransitionEffect("DONE", "Won't Do", now).resolution).toBe(
      "Won't Do",
    );
  });

  it("ออกจาก DONE (ไป TODO/IN_PROGRESS) → ล้าง resolution", () => {
    const e = resolveTransitionEffect("IN_PROGRESS", undefined, now);
    expect(e.resolution).toBeNull();
    expect(e.resolvedAt).toBeNull();
  });
});

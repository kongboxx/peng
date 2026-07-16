import { describe, it, expect } from "vitest";

import {
  createCommentSchema,
  updateCommentSchema,
} from "@/server/validation/comment.schema";

describe("createCommentSchema", () => {
  it("รับ body ปกติ + mentions ว่างเป็น default", () => {
    const r = createCommentSchema.parse({ body: "hello" });
    expect(r.body).toBe("hello");
    expect(r.mentions).toEqual([]);
  });

  it("trim ช่องว่างหัวท้าย", () => {
    const r = createCommentSchema.parse({ body: "  hi  " });
    expect(r.body).toBe("hi");
  });

  it("body ว่าง → error", () => {
    expect(() => createCommentSchema.parse({ body: "   " })).toThrow();
  });

  it("body ยาวเกิน 5000 → error", () => {
    expect(() =>
      createCommentSchema.parse({ body: "x".repeat(5001) }),
    ).toThrow();
  });

  it("รับ mentions ที่เป็น ObjectId hex 24 ตัว", () => {
    const id = "6a590f75fb53c62d24e2103d";
    const r = createCommentSchema.parse({ body: "hi", mentions: [id] });
    expect(r.mentions).toEqual([id]);
  });

  it("mentions รูปแบบผิด → error", () => {
    expect(() =>
      createCommentSchema.parse({ body: "hi", mentions: ["not-an-id"] }),
    ).toThrow();
  });
});

describe("updateCommentSchema", () => {
  it("ต้องมี body", () => {
    expect(() => updateCommentSchema.parse({})).toThrow();
  });

  it("ผ่านเมื่อ body ถูกต้อง", () => {
    const r = updateCommentSchema.parse({ body: "edited" });
    expect(r.body).toBe("edited");
  });
});

import { describe, it, expect } from "vitest";
import { z } from "zod";
import { AppError, errors, isAppError } from "@/server/errors/AppError";
import { normalizeError } from "@/server/errors/http";

describe("AppError catalog (spec D2)", () => {
  it("map แต่ละ code → HTTP status ตามตาราง", () => {
    expect(errors.validation("x").httpStatus).toBe(400);
    expect(errors.unauthenticated().httpStatus).toBe(401);
    expect(errors.forbidden().httpStatus).toBe(403);
    expect(errors.notFound().httpStatus).toBe(404);
    expect(errors.conflict("x").httpStatus).toBe(409);
    expect(errors.unprocessable("x").httpStatus).toBe(422);
    expect(errors.rateLimited().httpStatus).toBe(429);
    expect(errors.internal().httpStatus).toBe(500);
  });

  it("isAppError รู้จัก AppError", () => {
    expect(isAppError(errors.notFound())).toBe(true);
    expect(isAppError(new Error("plain"))).toBe(false);
  });
});

describe("normalizeError", () => {
  it("AppError → envelope { code, message, field }", () => {
    const out = normalizeError(errors.validation("อีเมลไม่ถูกต้อง", "email"));
    expect(out.status).toBe(400);
    expect(out.body.error).toEqual({
      code: "VALIDATION_ERROR",
      message: "อีเมลไม่ถูกต้อง",
      field: "email",
    });
  });

  it("ZodError → 400 VALIDATION_ERROR พร้อม field แรก", () => {
    const schema = z.object({ email: z.string().email() });
    const parsed = schema.safeParse({ email: "not-an-email" });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;

    const out = normalizeError(parsed.error);
    expect(out.status).toBe(400);
    expect(out.body.error.code).toBe("VALIDATION_ERROR");
    expect(out.body.error.field).toBe("email");
  });

  it("Mongo duplicate key (11000) → 409 CONFLICT", () => {
    const dup = Object.assign(new Error("E11000 duplicate key"), {
      code: 11000,
      keyPattern: { key: 1 },
    });
    const out = normalizeError(dup);
    expect(out.status).toBe(409);
    expect(out.body.error.code).toBe("CONFLICT");
    expect(out.body.error.field).toBe("key");
  });

  it("error ที่ไม่รู้จัก → 500 INTERNAL และไม่ leak ข้อความจริง", () => {
    const out = normalizeError(new Error("secret db string leaked"));
    expect(out.status).toBe(500);
    expect(out.body.error.code).toBe("INTERNAL");
    expect(out.body.error.message).not.toContain("secret");
  });

  it("AppError ตรง instance ผ่าน instanceof ได้", () => {
    const e = new AppError("NOT_FOUND", "x");
    expect(e instanceof AppError).toBe(true);
  });
});

/**
 * Error catalog (spec D2). Pure module — ไม่ import next/zod/mongoose
 * เพื่อให้ service layer และ CLI scripts throw ได้อิสระ.
 * การ map เป็น HTTP response อยู่ที่ `./http.ts`.
 */

export type AppErrorCode =
  | "VALIDATION_ERROR" // 400 — input ไม่ผ่าน validate (มี field)
  | "UNAUTHENTICATED" // 401 — ไม่มี session / token หมดอายุ
  | "FORBIDDEN" // 403 — role ไม่มีสิทธิ์ / transition condition ไม่ผ่าน
  | "NOT_FOUND" // 404 — ไม่พบ resource
  | "CONFLICT" // 409 — optimistic lock / duplicate / เกิน active sprint
  | "UNPROCESSABLE" // 422 — ผิด business rule
  | "RATE_LIMITED" // 429 — เกิน rate limit
  | "INTERNAL"; // 500 — error ไม่คาดคิด

export const HTTP_STATUS: Record<AppErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE: 422,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

interface AppErrorOptions {
  /** ชื่อ field ที่ผิด (ใช้กับ VALIDATION_ERROR) */
  field?: string;
  /** error ต้นทาง (เก็บไว้ debug ไม่ส่งให้ client) */
  cause?: unknown;
}

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly httpStatus: number;
  readonly field?: string;

  constructor(
    code: AppErrorCode,
    message: string,
    options: AppErrorOptions = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "AppError";
    this.code = code;
    this.httpStatus = HTTP_STATUS[code];
    this.field = options.field;
    // ให้ instanceof ทำงานถูกเมื่อ compile ลง ES5-ish target
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}

/** factory helpers — ให้ throw ได้อ่านง่ายใน service layer */
export const errors = {
  validation: (message: string, field?: string) =>
    new AppError("VALIDATION_ERROR", message, { field }),
  unauthenticated: (message = "กรุณาเข้าสู่ระบบ") =>
    new AppError("UNAUTHENTICATED", message),
  forbidden: (message = "คุณไม่มีสิทธิ์ทำรายการนี้") =>
    new AppError("FORBIDDEN", message),
  notFound: (message = "ไม่พบข้อมูลที่ต้องการ") =>
    new AppError("NOT_FOUND", message),
  conflict: (message: string, cause?: unknown) =>
    new AppError("CONFLICT", message, { cause }),
  unprocessable: (message: string, field?: string) =>
    new AppError("UNPROCESSABLE", message, { field }),
  rateLimited: (message = "มีคำขอมากเกินไป กรุณาลองใหม่ภายหลัง") =>
    new AppError("RATE_LIMITED", message),
  internal: (message = "เกิดข้อผิดพลาดภายในระบบ", cause?: unknown) =>
    new AppError("INTERNAL", message, { cause }),
};

import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError, type AppErrorCode } from "./AppError";

/** รูปแบบ error เดียวของทั้งระบบ (spec D1/D2) */
export interface ErrorBody {
  error: {
    code: AppErrorCode;
    message: string;
    field?: string;
  };
}

interface NormalizedError {
  status: number;
  body: ErrorBody;
}

/** ตรวจ Mongoose error แบบ duck-typing (เลี่ยง import mongoose ในไฟล์ route) */
function asMongoLikeError(
  err: unknown,
): {
  name?: string;
  code?: number;
  keyPattern?: Record<string, unknown>;
} | null {
  return typeof err === "object" && err !== null
    ? (err as {
        name?: string;
        code?: number;
        keyPattern?: Record<string, unknown>;
      })
    : null;
}

/** map error ใด ๆ → { status, body } ตาม error catalog */
export function normalizeError(err: unknown): NormalizedError {
  if (err instanceof AppError) {
    return {
      status: err.httpStatus,
      body: {
        error: { code: err.code, message: err.message, field: err.field },
      },
    };
  }

  if (err instanceof ZodError) {
    const first = err.issues[0];
    const field = first?.path.map(String).join(".") || undefined;
    return {
      status: 400,
      body: {
        error: {
          code: "VALIDATION_ERROR",
          message: first?.message ?? "ข้อมูลไม่ถูกต้อง",
          field,
        },
      },
    };
  }

  const mongoErr = asMongoLikeError(err);
  if (mongoErr) {
    // duplicate key → CONFLICT
    if (mongoErr.code === 11000) {
      const field = mongoErr.keyPattern
        ? Object.keys(mongoErr.keyPattern)[0]
        : undefined;
      return {
        status: 409,
        body: {
          error: {
            code: "CONFLICT",
            message: "ข้อมูลซ้ำกับที่มีอยู่แล้ว",
            field,
          },
        },
      };
    }
    // schema validation ของ Mongoose → VALIDATION_ERROR
    if (mongoErr.name === "ValidationError") {
      return {
        status: 400,
        body: {
          error: { code: "VALIDATION_ERROR", message: "ข้อมูลไม่ถูกต้อง" },
        },
      };
    }
  }

  // ไม่รู้จัก → 500 และ "ไม่ leak" รายละเอียดออก client (log ไว้ debug)
  console.error("[unhandled error]", err);
  return {
    status: 500,
    body: {
      error: { code: "INTERNAL", message: "เกิดข้อผิดพลาดภายในระบบ" },
    },
  };
}

/** ใช้ใน route handler / server action ที่ต้องคืน HTTP */
export function toErrorResponse(err: unknown): NextResponse<ErrorBody> {
  const { status, body } = normalizeError(err);
  return NextResponse.json(body, { status });
}

/** success helper ให้ response ทั้งระบบสม่ำเสมอ */
export function jsonOk<T>(
  data: T,
  init?: { status?: number },
): NextResponse<T> {
  return NextResponse.json(data, { status: init?.status ?? 200 });
}

/**
 * ห่อ route handler: จับ error → คืน envelope มาตรฐานอัตโนมัติ
 * ใช้: export const POST = withErrorHandling(async (req) => { ... })
 */
export function withErrorHandling<Args extends unknown[]>(
  handler: (...args: Args) => Promise<NextResponse> | NextResponse,
) {
  return async (...args: Args): Promise<NextResponse> => {
    try {
      return await handler(...args);
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}

import { errors } from "@/server/errors/AppError";

/**
 * Rate limiter — fixed window, in-memory (spec T6.2).
 *
 * MVP = single instance → เก็บ counter ใน process memory พอ.
 * ตอน deploy หลายอินสแตนซ์ (T6.5) ให้สลับ store เป็น Redis INCR+EXPIRE
 * โดยคง signature `checkRateLimit` เดิม.
 */

interface Bucket {
  count: number;
  resetAt: number; // epoch ms ที่ window รีเซ็ต
}

const store = new Map<string, Bucket>();

// กัน map โตไม่จำกัด: เก็บกวาด bucket ที่หมดอายุเป็นระยะ
let lastSweep = 0;
const SWEEP_EVERY_MS = 60_000;

function sweep(now: number): void {
  if (now - lastSweep < SWEEP_EVERY_MS) return;
  lastSweep = now;
  for (const [key, b] of store) {
    if (b.resetAt <= now) store.delete(key);
  }
}

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
}

/**
 * นับ 1 ครั้งต่อการเรียก. เกิน limit ภายใน windowMs → ok=false.
 * @param key   ตัวระบุผู้ขอ เช่น `login:<ip>` หรือ `create-issue:<userId>`
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now();
  sweep(now);

  const b = store.get(key);
  if (!b || b.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1, retryAfterSec: 0 };
  }

  if (b.count >= limit) {
    return {
      ok: false,
      remaining: 0,
      retryAfterSec: Math.ceil((b.resetAt - now) / 1000),
    };
  }

  b.count += 1;
  return { ok: true, remaining: limit - b.count, retryAfterSec: 0 };
}

/** guard สำหรับ route handler: เกิน limit → throw 429 (withErrorHandling map เป็น envelope) */
export function enforceRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): void {
  const res = checkRateLimit(key, limit, windowMs);
  if (!res.ok) {
    throw errors.rateLimited(
      `มีคำขอมากเกินไป กรุณาลองใหม่ในอีก ${res.retryAfterSec} วินาที`,
    );
  }
}

/** พรีเซ็ตที่ใช้ซ้ำ */
export const RATE_LIMITS = {
  login: { limit: 10, windowMs: 5 * 60_000 }, // 10 ครั้ง / 5 นาที ต่อ IP
  create: { limit: 30, windowMs: 60_000 }, // 30 ครั้ง / นาที ต่อผู้ใช้
} as const;

/** ดึง client IP จาก proxy headers (fallback = "unknown") */
export function clientIp(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return headers.get("x-real-ip")?.trim() || "unknown";
}

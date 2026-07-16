import { describe, it, expect, vi, afterEach } from "vitest";
import {
  checkRateLimit,
  enforceRateLimit,
  clientIp,
} from "@/server/security/rate-limit";
import { isAppError } from "@/server/errors/AppError";

afterEach(() => {
  vi.useRealTimers();
});

describe("rate limiter (fixed window)", () => {
  it("อนุญาตจนถึง limit แล้วบล็อกคำขอถัดไป", () => {
    const key = `t-${Math.random()}`;
    for (let i = 0; i < 3; i++) {
      expect(checkRateLimit(key, 3, 60_000).ok).toBe(true);
    }
    const blocked = checkRateLimit(key, 3, 60_000);
    expect(blocked.ok).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
  });

  it("remaining นับถอยหลังถูกต้อง", () => {
    const key = `t-${Math.random()}`;
    expect(checkRateLimit(key, 2, 60_000).remaining).toBe(1);
    expect(checkRateLimit(key, 2, 60_000).remaining).toBe(0);
  });

  it("รีเซ็ตเมื่อ window หมดอายุ (fake timers = deterministic)", () => {
    vi.useFakeTimers();
    const key = `t-${Math.random()}`;
    expect(checkRateLimit(key, 1, 1000).ok).toBe(true);
    expect(checkRateLimit(key, 1, 1000).ok).toBe(false); // ยังในหน้าต่างเดิม
    vi.advanceTimersByTime(1001); // ข้าม window
    expect(checkRateLimit(key, 1, 1000).ok).toBe(true);
  });

  it("แต่ละ key แยกอิสระต่อกัน", () => {
    const a = `a-${Math.random()}`;
    const b = `b-${Math.random()}`;
    expect(checkRateLimit(a, 1, 60_000).ok).toBe(true);
    expect(checkRateLimit(a, 1, 60_000).ok).toBe(false);
    expect(checkRateLimit(b, 1, 60_000).ok).toBe(true);
  });

  it("enforceRateLimit โยน 429 เมื่อเกิน", () => {
    const key = `t-${Math.random()}`;
    enforceRateLimit(key, 1, 60_000);
    try {
      enforceRateLimit(key, 1, 60_000);
      expect.unreachable("ควร throw");
    } catch (err) {
      expect(isAppError(err)).toBe(true);
      if (isAppError(err)) expect(err.httpStatus).toBe(429);
    }
  });

  it("clientIp อ่าน x-forwarded-for ตัวแรก", () => {
    const h = new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" });
    expect(clientIp(h)).toBe("1.2.3.4");
    expect(clientIp(new Headers({ "x-real-ip": "9.9.9.9" }))).toBe("9.9.9.9");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

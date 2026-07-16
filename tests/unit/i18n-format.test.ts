import { describe, it, expect } from "vitest";
import { formatDateTime, formatDate } from "@/i18n/format";
import { isLocale, INTL_TAG } from "@/i18n/config";

describe("i18n format (timezone-aware)", () => {
  // 2026-07-17T00:30:00Z = 07:30 ตามเวลาไทย (UTC+7)
  const iso = "2026-07-17T00:30:00.000Z";

  it("แสดงเวลาตาม timezone ที่ระบุ (ไม่พึ่ง TZ ของ runtime)", () => {
    // ใช้ locale ไทย = นาฬิกา 24 ชม. เทียบง่าย
    const bkk = formatDateTime(iso, "th", "Asia/Bangkok");
    const utc = formatDateTime(iso, "th", "UTC");
    expect(bkk).toContain("07:30");
    expect(utc).toContain("00:30");
  });

  it("default = ไทย + Asia/Bangkok", () => {
    expect(formatDateTime(iso)).toContain("07:30");
  });

  it("input ไม่ถูกต้อง → คืนสตริงว่าง", () => {
    expect(formatDateTime("not-a-date")).toBe("");
    expect(formatDate("")).toBe("");
  });

  it("รับ Date object ได้", () => {
    expect(formatDateTime(new Date(iso), "th", "UTC")).toContain("00:30");
  });
});

describe("i18n config", () => {
  it("isLocale ยอมรับเฉพาะ th/en", () => {
    expect(isLocale("th")).toBe(true);
    expect(isLocale("en")).toBe(true);
    expect(isLocale("fr")).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });

  it("INTL_TAG map ครบ", () => {
    expect(INTL_TAG.th).toBe("th-TH");
    expect(INTL_TAG.en).toBe("en-US");
  });
});

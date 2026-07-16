/**
 * i18n config (spec T6.3, OQ-7: ไทยก่อน + วางโครงไว้แปลเต็มเฟส 2).
 * ใช้แพตเทิร์น dictionary ของ Next เอง (dependency-free) —
 * เก็บเวลาเป็น UTC, แสดงผลตาม timezone ผู้ใช้.
 */
export const LOCALES = ["th", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "th";
export const DEFAULT_TIME_ZONE = "Asia/Bangkok";

/** cookie เก็บ locale ที่ผู้ใช้เลือก (อ่านได้ทั้ง client/server → ไม่ใช่ httpOnly) */
export const LOCALE_COOKIE = "peng_locale";

export function isLocale(value: string | undefined | null): value is Locale {
  return value != null && (LOCALES as readonly string[]).includes(value);
}

/** map locale → BCP-47 tag สำหรับ Intl */
export const INTL_TAG: Record<Locale, string> = {
  th: "th-TH",
  en: "en-US",
};

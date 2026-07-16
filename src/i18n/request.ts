import { cookies } from "next/headers";

import {
  LOCALE_COOKIE,
  DEFAULT_LOCALE,
  DEFAULT_TIME_ZONE,
  isLocale,
  type Locale,
} from "./config";
import { th, type Dictionary } from "./dictionaries/th";
import { en } from "./dictionaries/en";

const DICTIONARIES: Record<Locale, Dictionary> = { th, en };

/**
 * เลือก locale: cookie ที่ผู้ใช้ตั้ง > ค่าเริ่มต้น (ไทย — OQ-7 "ไทยก่อน").
 * ยังไม่ auto-detect จาก Accept-Language เพราะ EN ยังแปลไม่ครบ (เฟส 2).
 */
export async function resolveLocale(): Promise<Locale> {
  const cookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(cookie) ? cookie : DEFAULT_LOCALE;
}

/** โหลด dictionary (server component) — รันบน server เท่านั้น ไม่กระทบ bundle client */
export async function getDictionary(locale?: Locale): Promise<Dictionary> {
  const l = locale ?? (await resolveLocale());
  return DICTIONARIES[l];
}

/**
 * timezone ของผู้ใช้ — MVP คืนค่าเริ่มต้น Asia/Bangkok.
 * เฟส 2 อ่านจาก user profile/cookie แล้วส่งต่อ formatDateTime.
 */
export async function resolveTimeZone(): Promise<string> {
  return DEFAULT_TIME_ZONE;
}

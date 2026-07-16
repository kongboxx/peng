import {
  INTL_TAG,
  DEFAULT_LOCALE,
  DEFAULT_TIME_ZONE,
  type Locale,
} from "./config";

/**
 * ฟอร์แมตวันเวลาแบบ timezone-aware (spec T6.3).
 * pure — เรียกได้ทั้ง server และ client, ให้ผลตรงกัน (กัน hydration mismatch)
 * เพราะระบุ timeZone ชัด ไม่พึ่ง TZ ของ runtime.
 */
export function formatDateTime(
  input: string | number | Date,
  locale: Locale = DEFAULT_LOCALE,
  timeZone: string = DEFAULT_TIME_ZONE,
): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(INTL_TAG[locale], {
    dateStyle: "short",
    timeStyle: "short",
    timeZone,
  }).format(d);
}

/** เฉพาะวันที่ (ไม่มีเวลา) */
export function formatDate(
  input: string | number | Date,
  locale: Locale = DEFAULT_LOCALE,
  timeZone: string = DEFAULT_TIME_ZONE,
): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(INTL_TAG[locale], {
    dateStyle: "medium",
    timeZone,
  }).format(d);
}

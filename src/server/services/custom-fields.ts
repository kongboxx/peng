import { errors } from "@/server/errors/AppError";
import type { CustomFieldType } from "@/lib/constants";

/**
 * Pure helpers สำหรับ custom field — ไม่แตะ DB/next/mongoose (unit-testable).
 * def ถูกส่งเข้ามาเป็นพารามิเตอร์ (มาจาก project.customFields ที่ service โหลดไว้).
 */

export interface CustomFieldOptionLike {
  _id: unknown;
  label: string;
}

export interface CustomFieldDefLike {
  _id: unknown;
  name: string;
  type: CustomFieldType;
  required: boolean;
  options: CustomFieldOptionLike[];
}

const TEXT_MAX = 500;

/**
 * ตรวจ + normalize ค่า custom field เทียบกับ def ของโปรเจกต์.
 * - partial=false (create): required ที่ว่าง → error
 * - partial=true (update): ข้าม field ที่ไม่ถูกส่งมา; ล้างค่า (ว่าง+ไม่ required) → null
 * คืน map (key = String(def._id)) — key แปลกปลอมถูก strip ทิ้ง.
 */
export function validateCustomFields(
  defs: CustomFieldDefLike[],
  raw: Record<string, unknown> | undefined,
  opts: { partial: boolean },
): Record<string, unknown> {
  const input = raw ?? {};
  const out: Record<string, unknown> = {};

  for (const def of defs) {
    const id = String(def._id);
    const present = Object.prototype.hasOwnProperty.call(input, id);
    if (opts.partial && !present) continue;

    const value = input[id];
    // whitespace-only ถือว่าว่าง (กัน required ถูกเลี่ยงด้วยช่องว่าง)
    const trimmed = typeof value === "string" ? value.trim() : value;
    const isEmpty =
      trimmed === undefined ||
      trimmed === null ||
      trimmed === "" ||
      (Array.isArray(trimmed) && trimmed.length === 0);

    if (isEmpty) {
      if (def.required) {
        throw errors.unprocessable(
          `กรุณากรอก "${def.name}"`,
          `customFields.${id}`,
        );
      }
      if (opts.partial) out[id] = null; // เคลียร์ค่าเดิม
      continue;
    }

    out[id] = coerce(def, value, id);
  }

  return out;
}

function coerce(def: CustomFieldDefLike, value: unknown, id: string): unknown {
  const fail = (msg: string) =>
    errors.unprocessable(`${def.name}: ${msg}`, `customFields.${id}`);

  switch (def.type) {
    case "text": {
      const s = String(value).trim();
      if (s.length > TEXT_MAX) throw fail(`ยาวเกิน ${TEXT_MAX} ตัวอักษร`);
      return s;
    }
    case "number": {
      const n = typeof value === "number" ? value : Number(value);
      if (!Number.isFinite(n)) throw fail("ต้องเป็นตัวเลข");
      return n;
    }
    case "checkbox":
      return value === true || value === "true" || value === "on";
    case "date": {
      const d = value instanceof Date ? value : new Date(String(value));
      if (Number.isNaN(d.getTime())) throw fail("รูปแบบวันที่ไม่ถูกต้อง");
      return d;
    }
    case "select": {
      const optId = String(value);
      if (!def.options.some((o) => String(o._id) === optId))
        throw fail("ตัวเลือกไม่ถูกต้อง");
      return optId;
    }
    case "multiselect": {
      const arr = Array.isArray(value) ? value : [value];
      const valid = new Set(def.options.map((o) => String(o._id)));
      const ids: string[] = [];
      for (const v of arr) {
        const optId = String(v);
        if (!valid.has(optId)) throw fail("ตัวเลือกไม่ถูกต้อง");
        if (!ids.includes(optId)) ids.push(optId);
      }
      return ids;
    }
    default:
      throw fail("ชนิดฟิลด์ไม่รองรับ");
  }
}

/** แปลงค่าที่เก็บ → ข้อความอ่านง่าย (ใช้ใน activity log / ผลค้นหา). null = ไม่มีค่า */
export function formatCustomFieldValue(
  def: CustomFieldDefLike,
  value: unknown,
): string | null {
  if (value === undefined || value === null || value === "") return null;
  switch (def.type) {
    case "checkbox":
      return value ? "ใช่" : "ไม่ใช่";
    case "date": {
      const d = value instanceof Date ? value : new Date(String(value));
      return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
    }
    case "select": {
      const opt = def.options.find((o) => String(o._id) === String(value));
      return opt?.label ?? null;
    }
    case "multiselect": {
      const arr = Array.isArray(value) ? value : [];
      const labels = arr
        .map((v) => def.options.find((o) => String(o._id) === String(v))?.label)
        .filter((x): x is string => Boolean(x));
      return labels.length ? labels.join(", ") : null;
    }
    default:
      return String(value);
  }
}

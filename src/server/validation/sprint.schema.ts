import { z } from "zod";

/** วันที่จาก <input type="date"> — "" หรือ null = ล้างค่า */
const dateField = z.preprocess(
  (v) => (v === "" || v === null ? null : v),
  z.coerce.date().nullable(),
);

const nameField = z
  .string()
  .trim()
  .min(1, "กรุณากรอกชื่อ sprint")
  .max(100, "ชื่อ sprint ยาวเกิน 100 ตัวอักษร");

const goalField = z
  .string()
  .trim()
  .max(500, "เป้าหมายยาวเกิน 500 ตัวอักษร")
  .nullish();

/** วันสิ้นสุดต้องไม่มาก่อนวันเริ่ม (เช็คเฉพาะเมื่อมีทั้งคู่) */
export function dateRangeOk(d: {
  startDate?: Date | null;
  endDate?: Date | null;
}): boolean {
  if (!d.startDate || !d.endDate) return true;
  return d.endDate.getTime() >= d.startDate.getTime();
}

const DATE_RANGE_ERROR = {
  message: "วันสิ้นสุดต้องไม่มาก่อนวันเริ่ม",
  path: ["endDate"],
};

export const createSprintSchema = z
  .object({
    name: nameField,
    goal: goalField,
    startDate: dateField.optional(),
    endDate: dateField.optional(),
  })
  .refine(dateRangeOk, DATE_RANGE_ERROR);

/** แก้ไข sprint — ส่งเฉพาะ field ที่ต้องการเปลี่ยน (ช่วงวันตรวจหลัง merge ในเซอร์วิส) */
export const updateSprintSchema = z.object({
  name: nameField.optional(),
  goal: goalField,
  startDate: dateField.optional(),
  endDate: dateField.optional(),
});

/** ปิด sprint: เลือกปลายทางของงานค้าง (status≠Done) — backlog หรือ sprint ปลายทาง (BR-009) */
export const completeSprintSchema = z.object({
  moveUnfinishedTo: z
    .union([z.literal("backlog"), z.string().regex(/^[a-f\d]{24}$/i)])
    .default("backlog"),
});

export type CreateSprintInput = z.infer<typeof createSprintSchema>;
export type UpdateSprintInput = z.infer<typeof updateSprintSchema>;
export type CompleteSprintInput = z.infer<typeof completeSprintSchema>;

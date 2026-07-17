import { z } from "zod";

/**
 * รูปโปรไฟล์เก็บเป็น data URL (base64) ตรงในเอกสาร user — ไม่มี object storage
 * ภายนอก (S3) ในสโคปนี้ จึงย่อรูปฝั่ง client เหลือ 128px ก่อนส่ง.
 * รับได้ 3 แบบ: data:image/... (อัปโหลดใหม่), http(s) URL (avatar จาก Google
 * OAuth เดิม), หรือ "" (ลบรูป).
 */
const MAX_IMAGE_CHARS = 500_000; // ~360KB base64 — กันเอกสารบวมเกินจำเป็น

const imageField = z
  .string()
  .max(MAX_IMAGE_CHARS, "รูปมีขนาดใหญ่เกินไป")
  .refine(
    (v) => v === "" || v.startsWith("data:image/") || /^https?:\/\//.test(v),
    "รูปไม่ถูกต้อง",
  );

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "กรุณากรอกชื่อที่แสดง")
    .max(80, "ชื่อยาวเกินไป (ไม่เกิน 80 ตัวอักษร)"),
  image: imageField.optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

import type { ZodError } from "zod";

/** state มาตรฐานของฟอร์มที่ใช้กับ useActionState */
export interface FormState {
  error?: string;
  fieldErrors?: Record<string, string>;
}

/** แปลง ZodError → map ของ field → ข้อความ (เอา error แรกของแต่ละ field) */
export function zodFieldErrors(err: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.map(String).join(".") || "form";
    out[key] ??= issue.message;
  }
  return out;
}

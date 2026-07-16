/** state ของฟอร์ม auth (แชร์ระหว่าง server action กับ client form) */
export interface AuthFormState {
  error?: string;
  fieldErrors?: Record<string, string>;
}

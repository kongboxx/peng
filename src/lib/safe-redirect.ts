const DEFAULT_REDIRECT = "/dashboard";

/**
 * ตรวจว่าค่าที่จะใช้เป็นปลายทาง redirect (เช่น ?next=... หลังล็อกอิน) ปลอดภัย
 * พอจะส่งต่อให้ signIn({ redirectTo }) ได้ — ต้องเป็น relative path ขึ้นต้น
 * ด้วย "/" เดี่ยวเท่านั้น (กัน open-redirect):
 * - ปฏิเสธค่าที่ไม่ใช่ string / ว่างเปล่า
 * - ปฏิเสธ "//evil.com" และ "/\evil.com" (protocol-relative URL — เบราว์เซอร์
 *   บางตัวตีความ backslash เป็น forward slash เลยต้องกันด้วย)
 * - ปฏิเสธ path ที่แฝง scheme เช่น "/ javascript:alert(1)" (เบราว์เซอร์ trim
 *   ช่องว่าง/control char นำหน้าออกก่อน parse URL จึงต้องกันแพทเทิร์นนี้ด้วย)
 */
export function isSafeRedirectPath(path: unknown): path is string {
  if (typeof path !== "string" || path.length === 0) return false;
  if (!path.startsWith("/")) return false;
  if (path.startsWith("//") || path.startsWith("/\\")) return false;
  if (/^\/\s*[a-zA-Z][a-zA-Z0-9+.-]*:/.test(path)) return false;
  return true;
}

/** คืน path ปลอดภัยสำหรับใช้เป็น redirectTo หลังล็อกอิน — ตกไปที่ dashboard เสมอถ้าไม่ผ่านตรวจ */
export function safeRedirectTarget(path: unknown): string {
  return isSafeRedirectPath(path) ? path : DEFAULT_REDIRECT;
}

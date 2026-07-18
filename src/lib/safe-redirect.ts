const DEFAULT_REDIRECT = "/dashboard";

/**
 * ตรวจว่าค่าที่จะใช้เป็นปลายทาง redirect (เช่น ?next=... หลังล็อกอิน) ปลอดภัย
 * พอจะส่งต่อให้ signIn({ redirectTo }) ได้ — ต้องเป็น relative path ขึ้นต้น
 * ด้วย "/" เดี่ยวเท่านั้น (กัน open-redirect):
 * - ปฏิเสธค่าที่ไม่ใช่ string / ว่างเปล่า
 * - ปฏิเสธค่าที่มี control character (tab, LF, CR ฯลฯ) แทรกอยู่ที่ไหนก็ตาม —
 *   เบราว์เซอร์ตัดอักขระเหล่านี้ทิ้งก่อน parse URL ตามสเปก WHATWG (เช่น
 *   "/\t//evil.com" ถูกเบราว์เซอร์มองเป็น "//evil.com") จึงต้องปฏิเสธไปเลย
 *   แทนที่จะ sanitize เงียบๆ เพราะปลายทางที่มี control character ไม่มีทางถูกต้อง
 * - ปฏิเสธ "//evil.com" และ "/\evil.com" (protocol-relative URL — เบราว์เซอร์
 *   บางตัวตีความ backslash เป็น forward slash เลยต้องกันด้วย)
 * - ปฏิเสธ path ที่แฝง scheme เช่น "/ javascript:alert(1)" (เบราว์เซอร์ trim
 *   ช่องว่าง/control char นำหน้าออกก่อน parse URL จึงต้องกันแพทเทิร์นนี้ด้วย)
 */
export function isSafeRedirectPath(path: unknown): path is string {
  if (typeof path !== "string" || path.length === 0) return false;
  const stripped = path.replace(/[\x00-\x1f\x7f]/g, "");
  if (stripped !== path) return false;
  if (!stripped.startsWith("/")) return false;
  if (stripped.startsWith("//") || stripped.startsWith("/\\")) return false;
  if (/^\/\s*[a-zA-Z][a-zA-Z0-9+.-]*:/.test(stripped)) return false;
  return true;
}

/** คืน path ปลอดภัยสำหรับใช้เป็น redirectTo หลังล็อกอิน — ตกไปที่ dashboard เสมอถ้าไม่ผ่านตรวจ */
export function safeRedirectTarget(path: unknown): string {
  return isSafeRedirectPath(path) ? path : DEFAULT_REDIRECT;
}

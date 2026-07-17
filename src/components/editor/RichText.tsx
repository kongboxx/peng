/**
 * แสดงผล rich-text (read-only) จาก HTML ที่ถูก sanitize แล้วตอนบันทึก
 * (ดู src/server/lib/richText.ts) — จึง render ตรง ๆ ได้อย่างปลอดภัย
 * ใช้ได้ทั้ง server/client component (ไม่มี state)
 */
export function RichText({ html }: { html: string }) {
  return (
    <div
      className="rich-text text-sm leading-relaxed"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

import sanitizeHtml from "sanitize-html";

/**
 * ทำความสะอาด HTML จาก rich-text editor (TipTap) ก่อนเก็บลง DB (กัน XSS)
 * — allowlist แท็ก/attribute ให้ตรงกับความสามารถของ editor เท่านั้น
 * — client ที่ยิง HTML แปลก ๆ เข้ามาตรง ๆ จะถูกกรองทิ้งที่ชั้น server นี้
 */
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p",
    "br",
    "strong",
    "em",
    "s",
    "code",
    "pre",
    "h1",
    "h2",
    "h3",
    "ul",
    "ol",
    "li",
    "blockquote",
    "a",
  ],
  allowedAttributes: {
    a: ["href", "target", "rel"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  // ลิงก์ทุกอันเปิดแท็บใหม่ + rel ปลอดภัย
  transformTags: {
    a: sanitizeHtml.simpleTransform("a", {
      target: "_blank",
      rel: "noopener noreferrer nofollow",
    }),
  },
};

/** true ถ้า HTML ว่างเปล่าจริง (มีแต่ย่อหน้า/ช่องว่าง) — เก็บเป็น "" แทน */
function isEmptyHtml(html: string): boolean {
  return (
    html
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/g, "")
      .trim() === ""
  );
}

export function sanitizeRichText(html: string | undefined): string | undefined {
  if (html === undefined) return undefined;
  const clean = sanitizeHtml(html, OPTIONS).trim();
  return isEmptyHtml(clean) ? "" : clean;
}

import { describe, it, expect } from "vitest";
import { sanitizeRichText } from "@/server/lib/richText";

describe("sanitizeRichText (D1 rich text)", () => {
  it("คงแท็กจัดรูปแบบที่อนุญาต (bold/italic/heading/list/quote/code)", () => {
    const html =
      "<h2>หัวข้อ</h2><p><strong>ตัวหนา</strong> <em>เอียง</em> <s>ขีดฆ่า</s></p>" +
      "<ul><li>ข้อ 1</li></ul><ol><li>ลำดับ</li></ol>" +
      "<blockquote>อ้างอิง</blockquote><p><code>code</code></p>";
    expect(sanitizeRichText(html)).toBe(html);
  });

  it("ตัด <script> และ event handler ทิ้ง (กัน XSS)", () => {
    const out = sanitizeRichText(
      '<p onclick="steal()">ปกติ</p><script>alert(1)</script>',
    );
    expect(out).toBe("<p>ปกติ</p>");
    expect(out).not.toContain("script");
    expect(out).not.toContain("onclick");
  });

  it("ตัดลิงก์ javascript: และบังคับ rel/target ปลอดภัยบนลิงก์ที่เหลือ", () => {
    const evil = sanitizeRichText('<p><a href="javascript:alert(1)">x</a></p>');
    expect(evil).not.toContain("javascript:");

    const ok = sanitizeRichText('<a href="https://example.com">ลิงก์</a>');
    expect(ok).toContain('href="https://example.com"');
    expect(ok).toContain('rel="noopener noreferrer nofollow"');
    expect(ok).toContain('target="_blank"');
  });

  it('แปลง HTML ที่ว่างเปล่าจริง (ย่อหน้าเปล่า/ช่องว่าง) เป็น ""', () => {
    expect(sanitizeRichText("<p></p>")).toBe("");
    expect(sanitizeRichText("<p>  </p>")).toBe("");
    expect(sanitizeRichText("   ")).toBe("");
  });

  it("คง undefined ไว้ (field ไม่ได้ส่งมา) — ไม่ทับด้วยค่าว่าง", () => {
    expect(sanitizeRichText(undefined)).toBeUndefined();
  });

  it("ข้อความธรรมดา (legacy) ผ่านได้ไม่เพี้ยน", () => {
    expect(sanitizeRichText("รายละเอียดแบบข้อความล้วน")).toBe(
      "รายละเอียดแบบข้อความล้วน",
    );
  });
});

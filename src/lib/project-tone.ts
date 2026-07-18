/**
 * สีประจำโปรเจกต์ — เลือกจาก key แบบคงที่ (ไม่สุ่ม) โปรเจกต์เดิมจึงได้สีเดิมเสมอ
 * ทั้งฝั่ง server และ client ต้องคำนวณได้ผลตรงกัน ไม่งั้น hydration จะไม่ตรง
 */
const PROJECT_TONES = [
  "var(--accent)",
  "var(--brick)",
  "var(--pipe)",
  "var(--fire)",
  "var(--coin-ink)",
];

/** สีคงที่จากสตริงใด ๆ — ใช้ได้ทั้งกับ key ของโปรเจกต์และ id ของชนิดงาน */
export function paletteTone(key: string): string {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return PROJECT_TONES[h % PROJECT_TONES.length];
}

export function projectTone(projectKey: string): string {
  return paletteTone(projectKey);
}

/** ชุด style สำหรับป้ายตัวย่อโปรเจกต์ — พื้นอ่อน ขอบและตัวอักษรสีเดียวกัน */
export function projectBadgeStyle(projectKey: string) {
  const tone = projectTone(projectKey);
  return {
    color: tone,
    borderColor: `color-mix(in srgb, ${tone} 45%, transparent)`,
    background: `color-mix(in srgb, ${tone} 15%, transparent)`,
  };
}

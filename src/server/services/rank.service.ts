/**
 * LexoRank แบบเรียบง่าย (FR-022) — เก็บลำดับ backlog เป็น string ฐาน 26 (a–z)
 * เพื่อ "แทรกระหว่างสองอันได้โดยไม่ต้องรีเลขทั้งชุด".
 *
 * rank เป็น string ที่เทียบด้วย lexicographic order ตรง ๆ (a < b < ... < z, "a" < "aa" < "ab").
 * ลากการ์ดไปอยู่ระหว่าง prev กับ next → คำนวณ rank ใหม่ที่อยู่กึ่งกลางเชิงพจนานุกรม.
 */

const MIN_CHAR = "a".charCodeAt(0); // 97
const MAX_CHAR = "z".charCodeAt(0); // 122

/**
 * คืน rank string ที่ (prev < result < next) เชิง lexicographic.
 * prev/next เป็น null/"" ได้ (หมายถึงไม่มีขอบเขตด้านนั้น).
 * - ทั้งคู่ว่าง → rank กลาง ("m")
 * - prev ว่าง → rank ก่อน next
 * - next ว่าง → rank ต่อท้ายหลัง prev
 */
export function rankBetween(
  prev: string | null | undefined,
  next: string | null | undefined,
): string {
  const p = (prev ?? "").toLowerCase();
  const n = (next ?? "").toLowerCase();

  if (p && n && p >= n) {
    throw new Error(`rankBetween: prev (${p}) ต้องน้อยกว่า next (${n})`);
  }

  let rank = "";
  let i = 0;
  // ไม่มีทางวน infinite: ทุกก้าวถ้าไม่ return ก็ต่อ char แล้ว precision ละเอียดขึ้น
  for (;;) {
    const prevChar = i < p.length ? p.charCodeAt(i) : MIN_CHAR - 1;
    const nextChar = i < n.length ? n.charCodeAt(i) : MAX_CHAR + 1;

    if (prevChar === nextChar) {
      rank += String.fromCharCode(prevChar);
      i++;
      continue;
    }

    const mid = Math.floor((prevChar + nextChar) / 2);
    if (mid === prevChar) {
      // ตัวอักษรตำแหน่งนี้ติดกัน → ยึด char ของ prev แล้วลงลึกอีกตำแหน่ง
      rank += String.fromCharCode(prevChar);
      i++;
      continue;
    }
    rank += String.fromCharCode(mid);
    return rank;
  }
}

/**
 * สร้าง rank เรียงกัน n อัน กระจายสม่ำเสมอ (ใช้ตอน seed/rebalance backlog).
 * คืน string 2 ตัวอักษร (base-26²) เรียงจากน้อยไปมาก.
 */
export function genRanks(n: number): string[] {
  if (n <= 0) return [];
  const span = 26 * 26;
  const ranks: string[] = [];
  for (let i = 1; i <= n; i++) {
    const v = Math.max(1, Math.min(span - 1, Math.floor((span * i) / (n + 1))));
    const hi = Math.floor(v / 26);
    const lo = v % 26;
    ranks.push(
      String.fromCharCode(MIN_CHAR + hi) + String.fromCharCode(MIN_CHAR + lo),
    );
  }
  return ranks;
}

/** rank ต่อท้าย list (หลัง lastRank) — สะดวกตอนสร้าง issue ใหม่เข้า backlog */
export function rankForAppend(lastRank: string | null | undefined): string {
  return rankBetween(lastRank ?? null, null);
}

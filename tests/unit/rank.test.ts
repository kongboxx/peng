import { describe, it, expect } from "vitest";
import {
  rankBetween,
  genRanks,
  rankForAppend,
} from "@/server/services/rank.service";

describe("rankBetween (LexoRank / FR-022)", () => {
  it("ทั้งคู่ว่าง → rank กลาง", () => {
    const r = rankBetween(null, null);
    expect(r > "").toBe(true);
    expect(r).toBe("m");
  });

  it("prev ว่าง → อยู่ก่อน next", () => {
    const r = rankBetween(null, "m");
    expect(r < "m").toBe(true);
    expect(r > "").toBe(true);
  });

  it("next ว่าง → อยู่หลัง prev", () => {
    const r = rankBetween("m", null);
    expect(r > "m").toBe(true);
  });

  it("อยู่ระหว่างสองค่าติดกันได้ (ลงลึกอีกตัวอักษร)", () => {
    const r = rankBetween("a", "b");
    expect(r > "a").toBe(true);
    expect(r < "b").toBe(true);
  });

  it("แทรกซ้ำ ๆ ระหว่างสองค่าเดิมได้เรื่อย ๆ ไม่ชนกัน", () => {
    let lo = "a";
    const hi = "b";
    const seen = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const mid = rankBetween(lo, hi);
      expect(mid > lo).toBe(true);
      expect(mid < hi).toBe(true);
      expect(seen.has(mid)).toBe(false);
      seen.add(mid);
      lo = mid; // บีบช่องแคบลงเรื่อย ๆ
    }
  });

  it("prev >= next → โยน error", () => {
    expect(() => rankBetween("b", "a")).toThrow();
    expect(() => rankBetween("m", "m")).toThrow();
  });
});

describe("genRanks", () => {
  it("สร้าง n อัน เรียงจากน้อยไปมากแบบ strict", () => {
    const ranks = genRanks(5);
    expect(ranks).toHaveLength(5);
    for (let i = 1; i < ranks.length; i++) {
      expect(ranks[i - 1] < ranks[i]).toBe(true);
    }
  });

  it("n=0 → array ว่าง", () => {
    expect(genRanks(0)).toEqual([]);
  });

  it("สามารถแทรกระหว่างสองอันที่ genRanks สร้างได้", () => {
    const [a, b] = genRanks(2);
    const mid = rankBetween(a, b);
    expect(mid > a).toBe(true);
    expect(mid < b).toBe(true);
  });
});

describe("rankForAppend", () => {
  it("คืน rank ที่มากกว่าตัวสุดท้ายเสมอ", () => {
    const r1 = rankForAppend(null);
    const r2 = rankForAppend(r1);
    expect(r2 > r1).toBe(true);
  });
});

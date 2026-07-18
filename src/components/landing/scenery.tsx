/**
 * แถบหญ้า — วาดใบหญ้าทีละใบด้วย SVG ไม่ใช่แถบสีเรียบ
 * ใบหญ้าสุ่มความสูง/ความเอน แต่สุ่มด้วยสูตรคงที่ (ไม่ใช้ Math.random)
 * เพื่อให้ผลลัพธ์ฝั่ง server กับ client ตรงกัน ไม่เกิด hydration mismatch
 */

const H = 64; // ความสูงของ viewBox
const W = 1440;

/** ตัวสุ่มแบบกำหนดผลได้ (LCG) — seed เดิมได้หญ้ากอเดิมเสมอ */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/**
 * สร้าง path ของใบหญ้าหนึ่งชั้น
 * @param count จำนวนใบ
 * @param minH,maxH ช่วงความสูงของใบ
 * @param lean ความเอนสูงสุด (ซ้าย/ขวา)
 */
function bladeLayer(
  count: number,
  seed: number,
  minH: number,
  maxH: number,
  lean: number,
): string {
  const rand = rng(seed);
  const step = W / count;
  let d = "";
  for (let i = 0; i < count; i++) {
    // กระจายตำแหน่งรอบ ๆ ช่องของตัวเอง ไม่ให้เรียงเป็นระเบียบจนดูเป็นลาย
    const x = i * step + rand() * step * 0.9;
    const h = minH + rand() * (maxH - minH);
    const tilt = (rand() - 0.5) * 2 * lean;
    const w = 3 + rand() * 3; // ความหนาโคนใบ
    const tipX = x + w / 2 + tilt;
    d +=
      `M${x.toFixed(1)},${H}` +
      `Q${(x + tilt * 0.35).toFixed(1)},${(H - h * 0.55).toFixed(1)} ${tipX.toFixed(1)},${(H - h).toFixed(1)}` +
      `Q${(x + w + tilt * 0.3).toFixed(1)},${(H - h * 0.45).toFixed(1)} ${(x + w).toFixed(1)},${H}Z`;
  }
  return d;
}

// คำนวณครั้งเดียวตอน import — ไม่ต้องคิดใหม่ทุก render
const BACK = bladeLayer(150, 7, 22, 40, 7);
const MID = bladeLayer(120, 21, 30, 52, 10);
const FRONT = bladeLayer(90, 43, 38, 62, 13);

/** แถบหญ้าเต็มความกว้าง — ใบซ้อนสามชั้นให้เกิดความลึก */
export function GrassBand({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className={`block w-full ${className}`}
    >
      {/* ชั้นดินบาง ๆ ปิดโคนใบ ไม่ให้เห็นเป็นเส้นตัดตรง */}
      <rect
        x="0"
        y={H - 6}
        width={W}
        height="6"
        fill="var(--grass-back)"
        opacity="0.9"
      />
      <path d={BACK} fill="var(--grass-back)" />
      <path d={MID} fill="var(--grass-mid)" />
      <path d={FRONT} fill="var(--grass-front)" />
    </svg>
  );
}

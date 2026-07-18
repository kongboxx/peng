/**
 * แบรนด์ของ "แพลนเอง" — มาสคอตเพนกวิน (เล่นคำจาก เพน-กวิน / แพลน-เอง)
 * วาดด้วย SVG ล้วน ไม่มีไฟล์ภาพ ปรับขนาดได้ทุกจุดโดยไม่เสียความคม
 */

/** สีแบรนด์ของมาสคอต — คงที่ทั้งธีมสว่างและมืด เพื่อให้จำตัวได้เหมือนกัน */
const INK = "#16325c";
const INK_DEEP = "#0f2647";
const CREAM = "#fffdf7";
const BEAK = "#f5a01f";

/**
 * มาสคอตเต็มตัว
 * @param float ให้ลอยขึ้นลงเบา ๆ (ปิดเองเมื่อผู้ใช้ตั้ง prefers-reduced-motion)
 */
export function PengMascot({
  className = "h-24 w-auto",
  float = false,
}: {
  className?: string;
  float?: boolean;
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 120 128"
      className={`${float ? "anim-float" : ""} ${className}`}
    >
      {/* ตีนเป็ด */}
      <ellipse cx="45" cy="118" rx="14" ry="7" fill={BEAK} />
      <ellipse cx="75" cy="118" rx="14" ry="7" fill={BEAK} />
      {/* ปีกซ้าย-ขวา (วาดก่อนลำตัวให้ดูซ้อนอยู่ข้างหลัง) */}
      <ellipse
        cx="24"
        cy="74"
        rx="9"
        ry="24"
        fill={INK_DEEP}
        stroke="var(--mascot-edge)"
        strokeWidth="3"
      />
      <ellipse
        cx="96"
        cy="74"
        rx="9"
        ry="24"
        fill={INK_DEEP}
        stroke="var(--mascot-edge)"
        strokeWidth="3"
      />
      {/* ลำตัว */}
      <path
        d="M60 8c-24 0-38 20-38 48v18c0 26 17 42 38 42s38-16 38-42V56C98 28 84 8 60 8Z"
        fill={INK}
        stroke="var(--mascot-edge)"
        strokeWidth="3"
      />
      {/* พุงขาว */}
      <ellipse cx="60" cy="78" rx="26" ry="33" fill={CREAM} />
      {/* ตา */}
      <circle cx="49" cy="46" r="7.5" fill={CREAM} />
      <circle cx="71" cy="46" r="7.5" fill={CREAM} />
      <circle cx="50.5" cy="47" r="3.4" fill={INK} />
      <circle cx="72.5" cy="47" r="3.4" fill={INK} />
      {/* ปาก */}
      <path d="M60 55l8.5 7-8.5 6.5-8.5-6.5Z" fill={BEAK} />
    </svg>
  );
}

/** โลโก้มาร์ก — หัวเพนกวินในบล็อกมุมโค้ง ใช้เป็นไอคอนแอป/favicon/หัว sidebar */
export function PengMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`block-edge inline-flex items-center justify-center overflow-hidden rounded-xl bg-accent ${className}`}
    >
      <svg viewBox="0 0 48 48" className="h-full w-full">
        {/* หัว */}
        <path
          d="M24 6c-10 0-16 8-16 19v9c0 8 7 14 16 14s16-6 16-14v-9c0-11-6-19-16-19Z"
          fill={INK}
        />
        {/* พุง */}
        <ellipse cx="24" cy="34" rx="11" ry="13" fill={CREAM} />
        {/* ตา */}
        <circle cx="18" cy="21" r="4.2" fill={CREAM} />
        <circle cx="30" cy="21" r="4.2" fill={CREAM} />
        <circle cx="19" cy="21.6" r="2" fill={INK} />
        <circle cx="31" cy="21.6" r="2" fill={INK} />
        {/* ปาก */}
        <path d="M24 26l5 4.2-5 4-5-4Z" fill={BEAK} />
      </svg>
    </span>
  );
}

/** โลโก้เต็ม — มาร์ก + ชื่อแอป */
export function PengLogo({
  name,
  markClassName = "h-8 w-8",
  textClassName = "text-base",
}: {
  name: string;
  markClassName?: string;
  textClassName?: string;
}) {
  return (
    <span className="flex items-center gap-2.5">
      <PengMark className={markClassName} />
      <span className={`font-display font-bold ${textClassName}`}>{name}</span>
    </span>
  );
}

/**
 * แบรนด์ของ "แพลนเอง" — มาร์กเรขาคณิตเรียบ ๆ ไม่ใช่การ์ตูน
 * สามแถบเรียงลดหลั่น = รายการงานที่จัดลำดับแล้ว ซึ่งเป็นแก่นของตัวแอป
 */
export function PengMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-flex items-center justify-center rounded-lg bg-accent ${className}`}
    >
      <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="#fff">
        <rect x="3" y="4" width="18" height="4" rx="2" />
        <rect x="3" y="10" width="13" height="4" rx="2" opacity="0.8" />
        <rect x="3" y="16" width="8" height="4" rx="2" opacity="0.6" />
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
      <span className={`font-display font-semibold ${textClassName}`}>
        {name}
      </span>
    </span>
  );
}

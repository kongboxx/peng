/**
 * แบรนด์ของ "แพลนเอง" — มาร์กพิกเซลอาร์ต วาดบนตาราง 8×8 ช่องพอดี
 * ทุกช่องเป็นสี่เหลี่ยมเต็มหน่วย ไม่มีมุมโค้ง ไม่มีเส้นทแยง — กติกาเดียวกับสไปรต์ยุค 8-bit
 * รูป: สามแถบเรียงลดหลั่น = รายการงานที่จัดลำดับแล้ว ซึ่งเป็นแก่นของตัวแอป
 */
export function PengMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center border-[3px] border-border-strong bg-accent ${className}`}
      style={{ boxShadow: "2px 2px 0 0 var(--edge)" }}
    >
      {/* shapeRendering=crispEdges กัน browser ลบขอบให้เนียน ซึ่งจะทำลายความเป็นพิกเซล */}
      <svg
        viewBox="0 0 8 8"
        shapeRendering="crispEdges"
        className="h-[75%] w-[75%]"
        fill="#fff"
      >
        <rect x="1" y="1" width="6" height="1" />
        <rect x="1" y="3" width="4" height="1" />
        <rect x="1" y="5" width="2" height="1" />
        {/* จุดนำสายตาท้ายแถบ — บอกว่ารายการยังไล่ต่อลงไป */}
        <rect x="6" y="5" width="1" height="1" opacity="0.55" />
      </svg>
    </span>
  );
}

/** โลโก้เต็ม — มาร์ก + ชื่อแอป (ชื่อเป็นภาษาไทย ใช้ฟอนต์พิกเซลไม่ได้) */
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
    <span className="flex min-w-0 items-center gap-2.5">
      <PengMark className={markClassName} />
      <span className="flex min-w-0 flex-col leading-none">
        <span className={`truncate font-bold ${textClassName}`}>{name}</span>
        <span className="pixel-label mt-0.5 text-muted">peng</span>
      </span>
    </span>
  );
}

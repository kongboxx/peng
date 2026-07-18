/**
 * ชิ้นส่วนฉากประดับของหน้าแรก — วาดด้วย CSS/SVG ล้วน ไม่มีไฟล์ภาพและไม่มีตัวละคร
 * ทุกชิ้นเป็น decorative: aria-hidden เสมอ เพื่อไม่ให้ screen reader อ่านขยะ
 */

/** ก้อนเมฆทรงสามก้อนซ้อน (ใช้ .puff จาก globals.css) */
export function Cloud({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`puff cloud-puff h-8 w-20 bg-white/90 dark:bg-white/12 ${className}`}
    />
  );
}

/** พุ่มไม้ — ทรงเดียวกับเมฆแต่สีเขียว วางชิดพื้นหญ้า */
export function Bush({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`puff h-7 w-24 bg-[color-mix(in_srgb,var(--pipe)_88%,#000)] ${className}`}
    />
  );
}

/**
 * เหรียญ — วงกลมเหลืองมีขอบใน
 * @param spin หมุนหรือไม่ (ปิดไว้เมื่อวางแทรกในข้อความ ไม่งั้นดึงสายตาเกินไป)
 */
export function Coin({
  className = "",
  spin = true,
}: {
  className?: string;
  spin?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={`${spin ? "anim-coin" : ""} inline-flex h-7 w-7 items-center justify-center rounded-full bg-coin ring-2 ring-[color-mix(in_srgb,var(--coin)_60%,#000)] ${className}`}
    >
      <span className="h-3.5 w-1.5 rounded-full bg-[color-mix(in_srgb,var(--coin)_55%,#000)]" />
    </span>
  );
}

/** ดาว — SVG ห้าแฉก ลอยขึ้นลง */
export function Star({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`anim-float text-coin ${className}`}
      fill="currentColor"
    >
      <path d="M12 1.6l3.1 6.9 7.5.8-5.6 5 1.6 7.4L12 18l-6.6 3.7L7 14.3l-5.6-5 7.5-.8L12 1.6Z" />
    </svg>
  );
}

/** กล่องปริศนา "?" — สัญลักษณ์ของสิ่งที่ยังไม่รู้ ใช้ตกแต่งฉากฮีโร่ */
export function QBlock({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`hover-bump block-edge inline-flex h-12 w-12 items-center justify-center rounded-lg bg-coin font-display text-lg font-bold text-[color-mix(in_srgb,var(--coin)_40%,#000)] ring-2 ring-[color-mix(in_srgb,var(--coin)_55%,#000)] ${className}`}
    >
      ?
    </span>
  );
}

/** อิฐก้อนเดี่ยว — คู่กับ QBlock ในแถวบล็อกลอย */
export function BrickBlock({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`brick-pattern block-edge inline-block h-12 w-12 rounded-lg ring-2 ring-[color-mix(in_srgb,var(--brick)_55%,#000)] ${className}`}
    />
  );
}

/** ท่อเขียว — ปากท่อกว้างกว่าลำท่อ ใช้ปิดขอบล่างของฉาก */
export function Pipe({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`flex flex-col items-center ${className}`}>
      <span className="h-6 w-24 rounded-t-md bg-pipe ring-2 ring-[color-mix(in_srgb,var(--pipe)_55%,#000)]" />
      <span className="h-16 w-[4.75rem] bg-[color-mix(in_srgb,var(--pipe)_92%,#000)] ring-2 ring-[color-mix(in_srgb,var(--pipe)_55%,#000)]" />
    </div>
  );
}

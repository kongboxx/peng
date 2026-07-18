import type { ReactNode } from "react";

/**
 * หัวหน้าเพจมาตรฐาน — ชื่อหน้า + คำอธิบายว่าหน้านี้ใช้ทำอะไร + ปุ่มการกระทำหลัก
 * ทุกหน้าในแอปควรใช้ตัวนี้ ผู้ใช้จะได้รู้ทันทีว่าเข้ามาแล้วทำอะไรได้
 */
export function PageHeader({
  title,
  description,
  actions,
  breadcrumb,
  tone = "var(--accent)",
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  breadcrumb?: ReactNode;
  /** สีประจำหน้า ใช้กับแถบหน้าหัวข้อ — ให้ตรงกับสีเมนูข้างของหน้านั้น */
  tone?: string;
}) {
  return (
    <div className="flex flex-col gap-2 border-b-[3px] border-border-strong pb-4">
      {breadcrumb && (
        <div className="flex items-center gap-2 text-sm text-muted">
          {breadcrumb}
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          {/* แถบสีทึบหน้าหัวข้อ — ตัวคั่นแบบเดียวกับป้ายด่านในเกมยุคนั้น ไม่ใช้เส้นไล่เฉด */}
          <h1 className="flex items-center gap-2.5 text-2xl font-bold">
            <span
              aria-hidden
              className="h-6 w-1.5 shrink-0"
              style={{ background: tone }}
            />
            {title}
          </h1>
          {description && (
            <p className="max-w-2xl text-sm text-muted">{description}</p>
          )}
        </div>
        {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** กล่องหนึ่งหัวข้อในหน้าตั้งค่า — ชื่อหัวข้อ + บอกว่าส่วนนี้มีผลกับอะไร */
export function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="block-edge flex flex-col gap-4 border-[3px] border-border-strong bg-surface p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold">{title}</h2>
        {description && <p className="text-sm text-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * สถานะว่าง — บอกว่าหน้านี้ว่างเพราะอะไรและต้องทำอะไรต่อ
 * หน้าว่างที่ไม่มีคำแนะนำคือจุดที่ผู้ใช้หลงบ่อยที่สุด
 */
export function EmptyState({
  icon,
  title,
  hint,
  action,
}: {
  icon?: ReactNode;
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 border-[3px] border-dashed border-border bg-surface px-6 py-14 text-center">
      {icon && (
        <span className="flex h-11 w-11 items-center justify-center border-[3px] border-accent bg-accent-soft text-accent">
          {icon}
        </span>
      )}
      <p className="text-base font-semibold">{title}</p>
      {hint && (
        <p className="max-w-md text-sm leading-relaxed text-muted">{hint}</p>
      )}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

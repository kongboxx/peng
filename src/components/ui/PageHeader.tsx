import type { ReactNode } from "react";

import { PengMascot } from "@/components/brand/Brand";

/**
 * หัวหน้าเพจมาตรฐาน — ชื่อหน้า + คำอธิบายว่าหน้านี้ใช้ทำอะไร + ปุ่มการกระทำหลัก
 * ทุกหน้าในแอปควรใช้ตัวนี้ ผู้ใช้จะได้รู้ทันทีว่าเข้ามาแล้วทำอะไรได้
 */
export function PageHeader({
  title,
  description,
  actions,
  breadcrumb,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  breadcrumb?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 border-b-2 border-border pb-4">
      {breadcrumb && (
        <div className="flex items-center gap-2 text-sm text-muted">
          {breadcrumb}
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-display text-2xl font-bold">{title}</h1>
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
    <section className="flex flex-col gap-4 rounded-2xl border-2 border-border bg-surface p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-lg font-bold">{title}</h2>
        {description && <p className="text-sm text-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * สถานะว่าง — มาสคอตกับข้อความบอกว่าต้องทำอะไรต่อ
 * หน้าว่างที่ไม่มีคำแนะนำคือจุดที่ผู้ใช้หลงบ่อยที่สุด
 */
export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-border bg-surface px-6 py-12 text-center">
      <PengMascot className="h-20 w-auto opacity-90" float />
      <p className="font-display text-base font-bold">{title}</p>
      {hint && <p className="max-w-md text-sm text-muted">{hint}</p>}
      {action}
    </div>
  );
}

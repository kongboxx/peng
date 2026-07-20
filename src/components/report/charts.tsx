import type { ReactNode } from "react";

import type {
  CountSlice,
  BurndownPoint,
  VelocitySprint,
} from "@/server/services/report.service";

/**
 * การ์ดตัวเลขสรุป — ตัวเลขเป็นฟอนต์พิกเซล ป้ายกำกับเป็นข้อความปกติ
 * แถบสีบนหัวการ์ดคือสิ่งที่ทำให้แยกการ์ดออกจากกันได้ตอนกวาดตา ไม่ใช่ตัวหนังสือ
 */
export function StatCard({
  label,
  value,
  sub,
  tone = "var(--muted)",
}: {
  label: string;
  value: string | number;
  sub?: string;
  /** สีประจำการ์ด — แถบบนหัวและสีตัวเลข */
  tone?: string;
}) {
  return (
    <div className="block-edge flex flex-col border-[3px] border-border-strong bg-surface">
      <span aria-hidden className="h-1.5 w-full" style={{ background: tone }} />
      <div className="flex flex-col gap-1 px-4 py-3">
        <span className="text-xs font-medium text-muted">{label}</span>
        <span
          className="font-pixel text-2xl leading-tight"
          style={{ color: tone }}
        >
          {value}
        </span>
        {sub && <span className="text-xs text-muted">{sub}</span>}
      </div>
    </div>
  );
}

/**
 * กล่องกราฟหนึ่งใบ — หัวกล่องมีจุดสีประจำกล่อง
 * ก่อนหน้านี้ทุกกล่องหน้าตาเหมือนกันเป๊ะ เลยดูเป็นผืนเดียวกันไปหมด
 */
export function ChartPanel({
  title,
  tone = "var(--accent)",
  aside,
  children,
}: {
  title: string;
  tone?: string;
  /** ข้อความ/legend มุมขวาของหัวกล่อง */
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    // min-w-0 จำเป็น: grid item ปริยายเป็น min-width:auto กราฟที่กว้างเกิน
    // จะดันคอลัมน์ให้บานแทนที่จะเลื่อนอยู่ในกล่องตัวเอง
    <section className="block-edge flex min-w-0 flex-col gap-3 border-[3px] border-border-strong bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <span
            aria-hidden
            className="h-3 w-3 shrink-0"
            style={{ background: tone }}
          />
          <span className="truncate">{title}</span>
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** โดนัทสถานะ (SVG stroke-dasharray) — TODO/IN_PROGRESS/DONE */
export function StatusDonut({
  todo,
  inProgress,
  done,
  pct,
}: {
  todo: number;
  inProgress: number;
  done: number;
  pct: number;
}) {
  const total = todo + inProgress + done;
  const segments = [
    { value: todo, color: "var(--muted)", label: "ยังไม่เริ่ม" },
    { value: inProgress, color: "var(--accent)", label: "กำลังทำ" },
    { value: done, color: "var(--pipe)", label: "เสร็จแล้ว" },
  ];

  const r = 60;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    // wrap ได้เมื่อกล่องแคบ — ไม่งั้น legend โดนบีบจนตัดคำกลางคำ ("ยัง/ไม่/เริ่ม")
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <svg viewBox="0 0 160 160" className="h-36 w-36 shrink-0 -rotate-90">
        <circle
          cx="80"
          cy="80"
          r={r}
          fill="none"
          stroke="var(--surface-hover)"
          strokeWidth="18"
        />
        {total > 0 &&
          segments.map((s, i) => {
            if (s.value === 0) return null;
            const len = (s.value / total) * c;
            const dash = `${len} ${c - len}`;
            const el = (
              <circle
                key={i}
                cx="80"
                cy="80"
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth="18"
                strokeDasharray={dash}
                strokeDashoffset={-offset}
              />
            );
            offset += len;
            return el;
          })}
        <text
          x="80"
          y="80"
          textAnchor="middle"
          dominantBaseline="central"
          className="rotate-90 fill-foreground text-[26px] font-semibold"
          style={{ transformOrigin: "center" }}
        >
          {pct}%
        </text>
      </svg>
      <ul className="flex flex-col gap-2 text-sm">
        {segments.map((s) => (
          <li
            key={s.label}
            className="flex items-center gap-2 whitespace-nowrap"
          >
            <span
              className="h-3 w-3 shrink-0"
              style={{ backgroundColor: s.color }}
            />
            <span className="text-muted">{s.label}</span>
            <span className="font-pixel">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Burndown chart (SVG) — เส้นอุดมคติ (ประ) เทียบงานคงเหลือจริง (ทึบ) */
export function BurndownChart({
  points,
  committed,
  unit,
}: {
  points: BurndownPoint[];
  committed: number;
  unit: "points" | "issues";
}) {
  const W = 640;
  const H = 240;
  const padL = 34;
  const padR = 14;
  const padT = 14;
  const padB = 30;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const n = points.length;
  const yMax = Math.max(1, committed);
  const x = (i: number) => padL + (n <= 1 ? 0 : (i / (n - 1)) * innerW);
  const y = (v: number) => padT + (1 - v / yMax) * innerH;

  const idealPts = points.map((p, i) => `${x(i)},${y(p.ideal)}`).join(" ");
  const actualPts = points
    .map((p, i) => (p.remaining === null ? null : `${x(i)},${y(p.remaining)}`))
    .filter((s): s is string => s !== null)
    .join(" ");

  // เส้นแนวนอนอ้างอิง (0 / กลาง / เต็ม) — ตัดค่าซ้ำออก
  // เช่น sprint ที่ยังไม่มี points: yMax=1 จะได้ [0,1,1] ทำให้ key ซ้ำ
  const yTicks = [...new Set([0, Math.round(yMax / 2), yMax])];
  const unitLabel = unit === "points" ? "points" : "งาน";

  return (
    <div className="flex flex-col gap-2">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full min-w-[520px]"
          role="img"
          aria-label="กราฟ burndown"
        >
          {yTicks.map((t) => (
            <g key={t}>
              <line
                x1={padL}
                x2={W - padR}
                y1={y(t)}
                y2={y(t)}
                stroke="var(--border)"
                strokeWidth="1"
              />
              <text
                x={padL - 6}
                y={y(t)}
                textAnchor="end"
                dominantBaseline="central"
                className="fill-[var(--muted)] text-[11px]"
              >
                {t}
              </text>
            </g>
          ))}

          {/* เส้นอุดมคติ (ประ) */}
          <polyline
            points={idealPts}
            fill="none"
            stroke="var(--muted)"
            strokeWidth="1.5"
            strokeDasharray="5 4"
          />
          {/* งานคงเหลือจริง (ทึบ) */}
          {actualPts && (
            <polyline
              points={actualPts}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          <text x={padL} y={H - 8} className="fill-[var(--muted)] text-[11px]">
            {points[0]?.date}
          </text>
          <text
            x={W - padR}
            y={H - 8}
            textAnchor="end"
            className="fill-[var(--muted)] text-[11px]"
          >
            {points[n - 1]?.date}
          </text>
        </svg>
      </div>
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-5 bg-accent" />
          คงเหลือจริง
        </span>
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block h-0.5 w-5"
            style={{
              backgroundImage:
                "repeating-linear-gradient(90deg,var(--muted) 0 5px,transparent 5px 9px)",
            }}
          />
          อุดมคติ
        </span>
        <span className="ml-auto">
          เริ่มต้น {committed} {unitLabel}
        </span>
      </div>
    </div>
  );
}

/** Velocity — แท่งเทียบ commit vs เสร็จจริง ต่อ sprint ที่ปิดแล้ว */
export function VelocityList({ sprints }: { sprints: VelocitySprint[] }) {
  if (sprints.length === 0) {
    return <p className="text-sm text-muted">— ยังไม่มี sprint ที่ปิด —</p>;
  }
  const max = Math.max(
    1,
    ...sprints.flatMap((s) => [s.committed, s.completed]),
  );
  return (
    <ul className="flex flex-col gap-3">
      {sprints.map((s) => (
        <li key={s.name} className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-sm">
            <span className="min-w-0 truncate font-medium">{s.name}</span>
            <span className="shrink-0 text-xs text-muted">
              {s.completed}/{s.committed} pts
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-hover">
              <div
                className="h-full rounded-full bg-muted/60"
                style={{ width: `${(s.committed / max) * 100}%` }}
              />
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-hover">
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${(s.completed / max) * 100}%` }}
              />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** รายการกราฟแท่งแนวนอน (ใช้ทั้ง type/priority/assignee) */
export function BarList({
  slices,
  color = "var(--accent)",
}: {
  slices: CountSlice[];
  color?: string;
}) {
  const max = Math.max(1, ...slices.map((s) => s.count));
  if (slices.length === 0) {
    return <p className="text-sm text-muted">— ไม่มีข้อมูล —</p>;
  }
  return (
    <ul className="flex flex-col gap-2.5">
      {slices.map((s) => (
        <li key={s.key} className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-sm">
            <span className="flex min-w-0 items-center gap-1.5">
              {s.icon && <span className="shrink-0">{s.icon}</span>}
              <span className="truncate">{s.label}</span>
            </span>
            <span className="shrink-0 font-medium text-muted">{s.count}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-hover">
            <div
              className="h-full rounded-full"
              style={{
                width: `${(s.count / max) * 100}%`,
                backgroundColor: color,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

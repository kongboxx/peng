import type { CountSlice } from "@/server/services/report.service";

/** การ์ดตัวเลขสรุป (stat) แบบ Jira dashboard gadget */
export function StatCard({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string | number;
  sub?: string;
  accent?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface px-4 py-3">
      <span className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </span>
      <span
        className={`text-2xl font-semibold ${accent ? "text-accent" : "text-foreground"}`}
      >
        {value}
      </span>
      {sub && <span className="text-xs text-muted">{sub}</span>}
    </div>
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
    { value: done, color: "#22a06b", label: "เสร็จแล้ว" },
  ];

  const r = 60;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex items-center gap-5">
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
      <ul className="flex flex-col gap-1.5 text-sm">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-sm"
              style={{ backgroundColor: s.color }}
            />
            <span className="text-muted">{s.label}</span>
            <span className="font-medium">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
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

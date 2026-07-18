import Link from "next/link";

import type { RoadmapEpic } from "@/server/services/roadmap.service";
import type { StatusCategory } from "@/lib/constants";
import type { Locale } from "@/i18n/config";

/** สีแท่งตามหมวดสถานะ (ให้เข้ากับ donut ในหน้ารายงาน) */
const BAR_COLOR: Record<StatusCategory, string> = {
  DONE: "var(--pipe)",
  IN_PROGRESS: "var(--accent)",
  TODO: "var(--muted)",
};

const LABEL_W = "15rem"; // คอลัมน์ชื่อ Epic
const MONTH_W = 7; // rem ต่อ 1 เดือน (ใช้กำหนดความกว้างขั้นต่ำของราง)

function startOfMonthUTC(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}
function addMonthUTC(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
}

/**
 * Timeline/roadmap สไตล์ Jira — server component ล้วน (ไม่มี interactivity).
 * แกนเวลาแบ่งเป็นเดือน; แต่ละ Epic = แถบวางตามช่วง start→end + แถบความคืบหน้าด้านใน.
 */
export function RoadmapTimeline({
  projectKey,
  epics,
  now,
  locale,
}: {
  projectKey: string;
  epics: RoadmapEpic[];
  /** เวลาปัจจุบัน (epoch ms) — คำนวณฝั่ง service เพื่อไม่เรียก impure ใน render */
  now: number;
  locale: Locale;
}) {
  // ขอบเขตแกน = ต้นเดือนของ start ต่ำสุด ถึง ต้นเดือนถัดจาก end สูงสุด
  const axisStart = startOfMonthUTC(Math.min(...epics.map((e) => e.start)));
  const axisEnd = addMonthUTC(
    startOfMonthUTC(Math.max(...epics.map((e) => e.end))),
  );
  const span = axisEnd - axisStart || 1;

  const months: { left: number; width: number; label: string }[] = [];
  const monthFmt = new Intl.DateTimeFormat(
    locale === "th" ? "th-TH" : "en-US",
    { month: "short", year: "2-digit", timeZone: "UTC" },
  );
  for (let m = axisStart; m < axisEnd; m = addMonthUTC(m)) {
    const next = addMonthUTC(m);
    months.push({
      left: ((m - axisStart) / span) * 100,
      width: ((next - m) / span) * 100,
      label: monthFmt.format(new Date(m)),
    });
  }

  const todayPct =
    now >= axisStart && now <= axisEnd
      ? ((now - axisStart) / span) * 100
      : null;

  const trackMinWidth = `${months.length * MONTH_W}rem`;
  const gridCols = `${LABEL_W} minmax(0, 1fr)`;

  return (
    <div className="overflow-x-auto rounded-2xl border-2 border-border bg-surface">
      <div style={{ minWidth: `calc(${LABEL_W} + ${trackMinWidth})` }}>
        {/* ---------- header: แกนเดือน ---------- */}
        <div
          className="grid border-b border-border"
          style={{ gridTemplateColumns: gridCols }}
        >
          <div className="border-r border-border px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted">
            Epic
          </div>
          <div className="relative h-9">
            {months.map((mo, i) => (
              <div
                key={i}
                className="absolute top-0 flex h-full items-center border-r border-border px-2 text-xs text-muted"
                style={{ left: `${mo.left}%`, width: `${mo.width}%` }}
              >
                {mo.label}
              </div>
            ))}
          </div>
        </div>

        {/* ---------- แถว Epic ---------- */}
        {epics.map((e) => {
          const left = ((e.start - axisStart) / span) * 100;
          const width = ((e.end - e.start) / span) * 100;
          const estimated = !e.startExplicit || !e.endExplicit;
          const color = BAR_COLOR[e.statusCategory];
          return (
            <div
              key={e.key}
              className="grid border-b border-border last:border-b-0 hover:bg-surface-hover"
              style={{ gridTemplateColumns: gridCols }}
            >
              {/* ชื่อ + ความคืบหน้า */}
              <div className="flex min-w-0 items-center gap-2 border-r border-border px-3 py-2.5">
                <span className="shrink-0">{e.typeIcon}</span>
                <Link
                  href={`/projects/${projectKey}/issues/${e.key}`}
                  className="min-w-0 flex-1 truncate text-sm font-medium hover:text-accent hover:underline"
                  title={e.summary}
                >
                  {e.summary}
                </Link>
                {e.childrenTotal > 0 && (
                  <span className="shrink-0 text-xs text-muted">
                    {e.childrenDone}/{e.childrenTotal}
                  </span>
                )}
              </div>

              {/* ราง + แถบ */}
              <div className="relative h-11">
                {/* เส้นแบ่งเดือนจาง ๆ */}
                {months.map((mo, i) => (
                  <div
                    key={i}
                    className="absolute top-0 h-full border-r border-border/50"
                    style={{ left: `${mo.left + mo.width}%` }}
                  />
                ))}
                {/* เส้นวันนี้ */}
                {todayPct !== null && (
                  <div
                    className="absolute top-0 z-10 h-full w-px bg-red-500/70"
                    style={{ left: `${todayPct}%` }}
                    aria-hidden
                  />
                )}
                {/* แท่ง Epic */}
                <div
                  className={`absolute top-1/2 flex -translate-y-1/2 items-center overflow-hidden rounded-md ${
                    estimated ? "border border-dashed" : ""
                  }`}
                  style={{
                    left: `${left}%`,
                    width: `${width}%`,
                    minWidth: "2.75rem",
                    height: "1.5rem",
                    backgroundColor: estimated ? "transparent" : color,
                    borderColor: color,
                    color: estimated ? "var(--foreground)" : "#fff",
                  }}
                  title={`${e.key} · ${fmtRange(e.start, e.end, locale)}${
                    estimated ? " (ประมาณ)" : ""
                  }`}
                >
                  {/* แถบความคืบหน้า (เฉพาะแท่งที่ตั้งวันจริง) */}
                  {!estimated && e.progressPct > 0 && (
                    <div
                      className="absolute left-0 top-0 h-full bg-black/25"
                      style={{ width: `${e.progressPct}%` }}
                      aria-hidden
                    />
                  )}
                  <span className="relative z-10 truncate px-2 text-[11px] font-medium">
                    {e.key}
                    {e.childrenTotal > 0 && ` · ${e.progressPct}%`}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function fmtRange(start: number, end: number, locale: Locale): string {
  const f = new Intl.DateTimeFormat(locale === "th" ? "th-TH" : "en-US", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return `${f.format(new Date(start))} – ${f.format(new Date(end))}`;
}

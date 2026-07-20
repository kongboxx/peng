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

const LABEL_W = "18rem"; // คอลัมน์ชื่อ Epic
const DAY = 86_400_000;

function startOfMonthUTC(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}
function addMonthUTC(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
}
/** ต้นสัปดาห์ (จันทร์) แบบ UTC */
function startOfWeekUTC(ms: number): number {
  const d = new Date(ms);
  const dow = (d.getUTCDay() + 6) % 7; // จันทร์ = 0
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow);
}

interface Tick {
  start: number;
  end: number;
  label: string;
  /** ขีดหลัก = ขึ้นเดือนใหม่ ตีเส้นเข้มกว่าเพื่อให้กวาดตาหาเดือนได้ */
  major: boolean;
}

/**
 * Timeline/roadmap — server component ล้วน (ไม่มี interactivity)
 * แกนเวลาปรับหน่วยตามช่วงข้อมูล: ช่วงสั้นแบ่งเป็นสัปดาห์ ช่วงยาวแบ่งเป็นเดือน
 * เพราะ roadmap ที่กินเวลาไม่กี่สัปดาห์แต่ติดป้ายเป็น "เดือน" จะอ่านไม่ออกว่าอะไรอยู่ตรงไหน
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
  const intl = locale === "th" ? "th-TH" : "en-US";
  const dataStart = Math.min(...epics.map((e) => e.start));
  const dataEnd = Math.max(...epics.map((e) => e.end));
  const weekly = dataEnd - dataStart <= 100 * DAY;

  // ปัดขอบแกนออกไปให้ลงตัวกับหน่วย แท่งจะได้ไม่ชนขอบพอดีจนดูอึดอัด
  const axisStart = weekly
    ? startOfWeekUTC(dataStart)
    : startOfMonthUTC(dataStart);
  const axisEnd = weekly
    ? startOfWeekUTC(dataEnd) + 7 * DAY
    : addMonthUTC(startOfMonthUTC(dataEnd));
  const span = axisEnd - axisStart || 1;

  const ticks: Tick[] = [];
  if (weekly) {
    const dayMonth = new Intl.DateTimeFormat(intl, {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
    for (let t = axisStart; t < axisEnd; t += 7 * DAY) {
      const d = new Date(t);
      ticks.push({
        start: t,
        end: t + 7 * DAY,
        label: dayMonth.format(d),
        major: d.getUTCDate() <= 7, // สัปดาห์แรกของเดือน
      });
    }
  } else {
    const monthYear = new Intl.DateTimeFormat(intl, {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    });
    for (let t = axisStart; t < axisEnd; t = addMonthUTC(t)) {
      const next = addMonthUTC(t);
      ticks.push({
        start: t,
        end: next,
        label: monthYear.format(new Date(t)),
        major: new Date(t).getUTCMonth() === 0, // ขึ้นปีใหม่
      });
    }
  }

  const pct = (ms: number) => ((ms - axisStart) / span) * 100;
  const todayPct = now >= axisStart && now <= axisEnd ? pct(now) : null;
  // กว้างขั้นต่ำต่อหนึ่งช่อง — แคบกว่านี้ป้ายจะทับกัน
  const trackMinWidth = `${ticks.length * (weekly ? 5.5 : 8)}rem`;
  const gridCols = `${LABEL_W} minmax(0, 1fr)`;

  return (
    <div className="flex flex-col gap-3">
      <div className="block-edge overflow-x-auto border-[3px] border-border-strong bg-surface">
        <div style={{ minWidth: `calc(${LABEL_W} + ${trackMinWidth})` }}>
          {/* ---------- header: แกนเวลา ---------- */}
          <div
            className="sticky top-0 z-20 grid border-b border-border bg-surface"
            style={{ gridTemplateColumns: gridCols }}
          >
            <div className="pixel-label flex items-center border-r border-border px-4 py-2.5 text-muted">
              Epic ({epics.length})
            </div>
            <div className="relative h-11">
              {ticks.map((tk) => (
                <div
                  key={tk.start}
                  className={`absolute top-0 flex h-full items-center px-2 text-xs ${
                    tk.major
                      ? "border-l border-border font-semibold text-foreground"
                      : "border-l border-border/60 text-muted"
                  }`}
                  style={{
                    left: `${pct(tk.start)}%`,
                    width: `${pct(tk.end) - pct(tk.start)}%`,
                  }}
                >
                  {tk.label}
                </div>
              ))}
              {/* ป้ายวันนี้ — ยึดกับหัวแกน จะได้รู้ว่าเส้นแดงคืออะไร */}
              {todayPct !== null && (
                <div
                  className="absolute bottom-1 z-10 -translate-x-1/2 rounded-full bg-fire px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white"
                  style={{ left: `${todayPct}%` }}
                >
                  วันนี้
                </div>
              )}
            </div>
          </div>

          {/* ---------- แถว Epic ---------- */}
          {epics.map((e) => {
            const left = pct(e.start);
            const width = pct(e.end) - left;
            const estimated = !e.startExplicit || !e.endExplicit;
            const color = BAR_COLOR[e.statusCategory];
            const days = Math.max(1, Math.round((e.end - e.start) / DAY));
            return (
              <div
                key={e.key}
                className="grid border-b border-border last:border-b-0 hover:bg-surface-hover"
                style={{ gridTemplateColumns: gridCols }}
              >
                {/* ชื่อ + ช่วงเวลา + ความคืบหน้า */}
                <div className="flex min-w-0 flex-col gap-1 border-r border-border px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0">{e.typeIcon}</span>
                    <Link
                      href={`/projects/${projectKey}/issues/${e.key}`}
                      className="min-w-0 flex-1 truncate text-sm font-semibold hover:text-accent hover:underline"
                      title={e.summary}
                    >
                      {e.summary}
                    </Link>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted">
                    <span className="font-pixel">{e.key}</span>
                    <span>·</span>
                    <span className={estimated ? "italic" : ""}>
                      {fmtRange(e.start, e.end, locale)} ({days} วัน)
                      {estimated && " · ประมาณ"}
                    </span>
                  </div>
                  {e.childrenTotal > 0 && (
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-hover">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${e.progressPct}%`,
                            backgroundColor: color,
                          }}
                        />
                      </div>
                      <span className="shrink-0 font-pixel text-xs text-muted">
                        {e.childrenDone}/{e.childrenTotal}
                      </span>
                    </div>
                  )}
                </div>

                {/* ราง + แถบ */}
                <div className="relative h-[4.5rem]">
                  {/* เส้นแบ่งหน่วยเวลา — เข้มตรงขีดหลัก */}
                  {ticks.map((tk) => (
                    <div
                      key={tk.start}
                      className={`absolute top-0 h-full ${
                        tk.major
                          ? "border-l border-border"
                          : "border-l border-border/40"
                      }`}
                      style={{ left: `${pct(tk.start)}%` }}
                    />
                  ))}
                  {/* เส้นวันนี้ */}
                  {todayPct !== null && (
                    <div
                      className="absolute top-0 z-10 h-full w-0.5 bg-fire/60"
                      style={{ left: `${todayPct}%` }}
                      aria-hidden
                    />
                  )}
                  {/* แท่ง Epic */}
                  <div
                    className={`absolute top-1/2 flex h-8 -translate-y-1/2 items-center overflow-hidden rounded-lg ${
                      estimated ? "border border-dashed" : "shadow-sm"
                    }`}
                    style={{
                      left: `${left}%`,
                      width: `${width}%`,
                      minWidth: "4rem",
                      // วันที่เดาให้ = พื้นจาง + ขอบประ ให้ต่างจากวันที่ตั้งเองชัด ๆ
                      backgroundColor: estimated
                        ? `color-mix(in srgb, ${color} 18%, transparent)`
                        : color,
                      borderColor: color,
                      color: estimated ? "var(--foreground)" : "#fff",
                    }}
                    title={`${e.key} · ${fmtRange(e.start, e.end, locale)}${
                      estimated ? " (ประมาณ)" : ""
                    }`}
                  >
                    {/* ส่วนที่ทำเสร็จแล้ว — ทึบกว่าส่วนที่เหลือ */}
                    {!estimated && e.progressPct > 0 && (
                      <div
                        className="absolute top-0 left-0 h-full bg-black/25"
                        style={{ width: `${e.progressPct}%` }}
                        aria-hidden
                      />
                    )}
                    <span className="relative z-10 truncate px-2.5 text-xs font-semibold">
                      {e.childrenTotal > 0 ? `${e.progressPct}%` : e.key}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* คำอธิบายสัญลักษณ์ — ไม่มีตัวนี้ผู้ใช้เดาไม่ออกว่าแท่งประกับแท่งทึบต่างกันยังไง */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-6 rounded bg-accent" />
          ตั้งวันเริ่ม/กำหนดส่งไว้แล้ว
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-6 rounded border border-dashed border-accent" />
          ระบบเดาให้จากงานย่อย
        </span>
        <span className="flex items-center gap-1.5">
          {/* ตัวอย่างต้องเป็น "แท่งสีที่ถูกทับด้วยดำ" เหมือนของจริง ไม่ใช่ดำล้วน
              ดำล้วนบนพื้นมืดคือมองไม่เห็นอะไรเลย */}
          <span className="h-3 w-6 overflow-hidden rounded bg-accent">
            <span className="block h-full w-full bg-black/25" />
          </span>
          ส่วนที่เสร็จแล้ว
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-0.5 bg-fire" />
          วันนี้
        </span>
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

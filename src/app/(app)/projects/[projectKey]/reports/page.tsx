import Link from "next/link";

import { requireUser } from "@/server/auth/session";
import {
  getProjectReport,
  getSprintBurndown,
  getVelocity,
} from "@/server/services/report.service";
import { resolveLocale } from "@/i18n/request";
import { formatDate } from "@/i18n/format";
import {
  StatCard,
  StatusDonut,
  BarList,
  BurndownChart,
  VelocityList,
} from "@/components/report/charts";

interface Props {
  params: Promise<{ projectKey: string }>;
}

export const metadata = { title: "รายงาน · แพลนเอง" };

export default async function ProjectReportsPage({ params }: Props) {
  const { projectKey } = await params;
  const { userId } = await requireUser();
  const [{ report, project }, burndown, velocity, locale] = await Promise.all([
    getProjectReport(projectKey, userId),
    getSprintBurndown(projectKey, userId),
    getVelocity(projectKey, userId),
    resolveLocale(),
  ]);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <div className="flex items-center gap-2 text-sm">
        <Link
          href={`/projects/${project.key}`}
          className="text-muted hover:text-foreground hover:underline"
        >
          {project.key}
        </Link>
        <span className="text-muted">/</span>
        <h1 className="text-lg font-semibold">รายงาน</h1>
      </div>

      {report.total === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface px-4 py-12 text-center text-sm text-muted">
          ยังไม่มีงานในโปรเจกต์นี้ — สร้างงานก่อนเพื่อดูรายงาน
        </div>
      ) : (
        <>
          {/* stat cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard label="งานทั้งหมด" value={report.total} />
            <StatCard
              label="เสร็จแล้ว"
              value={report.byCategory.done}
              sub={`${report.completionPct}% ของทั้งหมด`}
              accent
            />
            <StatCard label="กำลังทำ" value={report.byCategory.inProgress} />
            <StatCard
              label="Story Points"
              value={`${report.points.done}/${report.points.total}`}
              sub="เสร็จ / ทั้งหมด"
            />
          </div>

          {/* donut + recently resolved */}
          <div className="grid gap-3 md:grid-cols-2">
            <section className="block-edge flex flex-col gap-3 border-[3px] border-border-strong bg-surface p-4">
              <h2 className="text-sm font-semibold">ภาพรวมสถานะ</h2>
              <StatusDonut
                todo={report.byCategory.todo}
                inProgress={report.byCategory.inProgress}
                done={report.byCategory.done}
                pct={report.completionPct}
              />
            </section>

            <section className="block-edge flex flex-col gap-3 border-[3px] border-border-strong bg-surface p-4">
              <h2 className="text-sm font-semibold">เสร็จล่าสุด</h2>
              {report.recentlyResolved.length === 0 ? (
                <p className="text-sm text-muted">— ยังไม่มีงานที่เสร็จ —</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border">
                  {report.recentlyResolved.map((r) => (
                    <li key={r.key} className="flex items-center gap-2.5 py-2">
                      <span className="shrink-0 text-base">{r.typeIcon}</span>
                      <Link
                        href={`/projects/${project.key}/issues/${r.key}`}
                        className="min-w-0 flex-1 truncate text-sm hover:underline"
                      >
                        {r.summary}
                      </Link>
                      <span className="shrink-0 text-xs text-muted">
                        {formatDate(r.resolvedAt, locale)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* burndown + velocity */}
          <div className="grid gap-3 md:grid-cols-2">
            <section className="block-edge flex flex-col gap-3 border-[3px] border-border-strong bg-surface p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold">Burndown</h2>
                {burndown.status === "ok" && (
                  <span className="truncate text-xs text-muted">
                    {burndown.sprintName}
                  </span>
                )}
              </div>
              {burndown.status === "ok" ? (
                <BurndownChart
                  points={burndown.points}
                  committed={burndown.committed}
                  unit={burndown.unit}
                />
              ) : burndown.status === "no-dates" ? (
                <p className="text-sm text-muted">
                  sprint “{burndown.sprintName}” ยังไม่ได้ตั้งวันเริ่ม/สิ้นสุด —
                  ตั้งวันที่เพื่อดู burndown
                </p>
              ) : (
                <p className="text-sm text-muted">
                  ยังไม่มี sprint ที่กำลังทำอยู่ (active)
                </p>
              )}
            </section>

            <section className="block-edge flex flex-col gap-3 border-[3px] border-border-strong bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Velocity</h2>
                <div className="flex items-center gap-3 text-xs text-muted">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-muted/60" />
                    commit
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-accent" />
                    เสร็จจริง
                  </span>
                </div>
              </div>
              <VelocityList sprints={velocity} />
            </section>
          </div>

          {/* breakdowns */}
          <div className="grid gap-3 md:grid-cols-3">
            <section className="block-edge flex flex-col gap-3 border-[3px] border-border-strong bg-surface p-4">
              <h2 className="text-sm font-semibold">ตามประเภทงาน</h2>
              <BarList slices={report.byType} />
            </section>
            <section className="block-edge flex flex-col gap-3 border-[3px] border-border-strong bg-surface p-4">
              <h2 className="text-sm font-semibold">ตามความสำคัญ</h2>
              <BarList slices={report.byPriority} color="var(--coin)" />
            </section>
            <section className="block-edge flex flex-col gap-3 border-[3px] border-border-strong bg-surface p-4">
              <h2 className="text-sm font-semibold">ตามผู้รับผิดชอบ</h2>
              <BarList slices={report.byAssignee} color="var(--brick)" />
            </section>
          </div>
        </>
      )}
    </div>
  );
}

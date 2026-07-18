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
  ChartPanel,
} from "@/components/report/charts";
import { EmptyState, PageHeader } from "@/components/ui/PageHeader";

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
      <PageHeader
        title="รายงาน"
        tone="var(--fire)"
        description="ภาพรวมความคืบหน้าของทั้งโปรเจกต์ — สถานะงาน burndown ของรอบปัจจุบัน และภาระของแต่ละคน"
        breadcrumb={
          <>
            <Link
              href={`/projects/${project.key}`}
              className="hover:text-foreground hover:underline"
            >
              {project.key}
            </Link>
            <span>/</span>
            <span className="text-foreground">รายงาน</span>
          </>
        }
      />

      {report.total === 0 ? (
        <EmptyState
          title="ยังไม่มีงานในโปรเจกต์นี้"
          hint="สร้างงานสักใบก่อน แล้วรายงานจะเริ่มสรุปให้อัตโนมัติ"
        />
      ) : (
        <>
          {/* stat cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard
              label="งานทั้งหมด"
              value={report.total}
              tone="var(--brick)"
            />
            <StatCard
              label="เสร็จแล้ว"
              value={report.byCategory.done}
              sub={`${report.completionPct}% ของทั้งหมด`}
              tone="var(--pipe)"
            />
            <StatCard
              label="กำลังทำ"
              value={report.byCategory.inProgress}
              tone="var(--accent)"
            />
            <StatCard
              label="Story Points"
              value={`${report.points.done}/${report.points.total}`}
              sub="เสร็จ / ทั้งหมด"
              tone="var(--coin-ink)"
            />
          </div>

          {/* donut + recently resolved */}
          <div className="grid gap-3 md:grid-cols-2">
            <ChartPanel title="ภาพรวมสถานะ" tone="var(--accent)">
              <StatusDonut
                todo={report.byCategory.todo}
                inProgress={report.byCategory.inProgress}
                done={report.byCategory.done}
                pct={report.completionPct}
              />
            </ChartPanel>

            <ChartPanel title="เสร็จล่าสุด" tone="var(--pipe)">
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
            </ChartPanel>
          </div>

          {/* burndown + velocity */}
          <div className="grid gap-3 md:grid-cols-2">
            <ChartPanel
              title="Burndown"
              tone="var(--fire)"
              aside={
                burndown.status === "ok" ? (
                  <span className="shrink-0 truncate text-xs text-muted">
                    {burndown.sprintName}
                  </span>
                ) : undefined
              }
            >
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
            </ChartPanel>

            <ChartPanel
              title="Velocity"
              tone="var(--brick)"
              aside={
                <div className="flex shrink-0 items-center gap-3 text-xs whitespace-nowrap text-muted">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-muted/60" />
                    commit
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-accent" />
                    เสร็จจริง
                  </span>
                </div>
              }
            >
              <VelocityList sprints={velocity} />
            </ChartPanel>
          </div>

          {/* breakdowns */}
          <div className="grid gap-3 md:grid-cols-3">
            <ChartPanel title="ตามประเภทงาน" tone="var(--accent)">
              <BarList slices={report.byType} />
            </ChartPanel>
            <ChartPanel title="ตามความสำคัญ" tone="var(--coin-ink)">
              <BarList slices={report.byPriority} color="var(--coin-ink)" />
            </ChartPanel>
            <ChartPanel title="ตามผู้รับผิดชอบ" tone="var(--brick)">
              <BarList slices={report.byAssignee} color="var(--brick)" />
            </ChartPanel>
          </div>
        </>
      )}
    </div>
  );
}

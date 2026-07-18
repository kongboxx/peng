import Link from "next/link";

import { requireUser } from "@/server/auth/session";
import { getRoadmap } from "@/server/services/roadmap.service";
import { resolveLocale } from "@/i18n/request";
import { RoadmapTimeline } from "@/components/roadmap/RoadmapTimeline";
import { EmptyState, PageHeader } from "@/components/ui/PageHeader";

interface Props {
  params: Promise<{ projectKey: string }>;
}

export const metadata = { title: "Roadmap · แพลนเอง" };

export default async function ProjectRoadmapPage({ params }: Props) {
  const { projectKey } = await params;
  const { userId } = await requireUser();
  const [{ project, epics, now }, locale] = await Promise.all([
    getRoadmap(projectKey, userId),
    resolveLocale(),
  ]);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <PageHeader
        title="Roadmap"
        description="ภาพรวมว่างานก้อนใหญ่ (Epic) แต่ละก้อนกินเวลาช่วงไหน และตอนนี้คืบหน้าไปเท่าไร"
        breadcrumb={
          <>
            <Link
              href={`/projects/${project.key}`}
              className="hover:text-foreground hover:underline"
            >
              {project.key}
            </Link>
            <span>/</span>
            <span>Roadmap</span>
          </>
        }
        actions={
          <Link
            href={`/projects/${project.key}/issues/new`}
            className="btn-block rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
          >
            + สร้างงาน
          </Link>
        }
      />

      {epics.length === 0 ? (
        <EmptyState
          title="ยังไม่มี Epic ในโปรเจกต์นี้"
          hint="Epic คือก้อนงานใหญ่ที่กินเวลาหลายสัปดาห์ เช่น “ระบบชำระเงิน” สร้าง Epic แล้วตั้งวันเริ่มกับกำหนดส่ง แถบเวลาจะขึ้นบนหน้านี้ทันที"
          action={
            <Link
              href={`/projects/${project.key}/issues/new`}
              className="btn-block mt-1 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
            >
              สร้างงาน แล้วเลือกชนิดเป็น Epic
            </Link>
          }
        />
      ) : (
        <>
          <p className="text-sm text-muted">
            แถบเส้นประ = วันที่ระบบอนุมานให้ (ยังไม่ได้ตั้งวันเริ่ม/กำหนดส่ง) —
            เปิดงาน Epic แล้วตั้ง “วันเริ่ม” และ “กำหนดส่ง” เพื่อวางแผนบน
            timeline ให้แม่นยำ
          </p>
          <RoadmapTimeline
            projectKey={project.key}
            epics={epics}
            now={now}
            locale={locale}
          />
        </>
      )}
    </div>
  );
}

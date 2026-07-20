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
        tone="var(--brick)"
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
          // ใช้ <a> ไม่ใช่ <Link> โดยตั้งใจ: soft-navigate จะโดน intercepting route
          // @modal/(.)issues/[issueKey] ดัก แล้วอ่าน "new" เป็นรหัสงาน → เด้ง notFound
          <a
            href={`/projects/${project.key}/issues/new?type=epic`}
            className="btn-block rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
          >
            + สร้าง Epic
          </a>
        }
      />

      {epics.length === 0 ? (
        <EmptyState
          title="ยังไม่มี Epic ในโปรเจกต์นี้"
          hint="Epic คือก้อนงานใหญ่ที่กินเวลาหลายสัปดาห์ เช่น “ระบบชำระเงิน” สร้าง Epic แล้วตั้งวันเริ่มกับกำหนดส่ง แถบเวลาจะขึ้นบนหน้านี้ทันที"
          action={
            // <a> ด้วยเหตุผลเดียวกับปุ่มด้านบน (กัน intercepting route ดัก /issues/new)
            <a
              href={`/projects/${project.key}/issues/new?type=epic`}
              className="btn-block mt-1 rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
            >
              สร้าง Epic แรก
            </a>
          }
        />
      ) : (
        // คำอธิบายสัญลักษณ์อยู่ใต้ตาราง ไม่ต้องมีย่อหน้านำอีก
        <RoadmapTimeline
          projectKey={project.key}
          epics={epics}
          now={now}
          locale={locale}
        />
      )}
    </div>
  );
}

import Link from "next/link";

import { requireUser } from "@/server/auth/session";
import { getRoadmap } from "@/server/services/roadmap.service";
import { resolveLocale } from "@/i18n/request";
import { RoadmapTimeline } from "@/components/roadmap/RoadmapTimeline";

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
      <div className="flex items-center gap-2 text-sm">
        <Link
          href={`/projects/${project.key}`}
          className="text-muted hover:text-foreground hover:underline"
        >
          {project.key}
        </Link>
        <span className="text-muted">/</span>
        <h1 className="text-lg font-semibold">Roadmap</h1>
      </div>

      {epics.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface px-4 py-12 text-center text-sm text-muted">
          ยังไม่มี Epic ในโปรเจกต์นี้ — สร้างงานประเภท Epic เพื่อวางแผน timeline
        </div>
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

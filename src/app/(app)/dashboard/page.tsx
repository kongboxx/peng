import Link from "next/link";

import { requireUser } from "@/server/auth/session";
import { auth } from "@/server/auth/auth";
import { advancedSearchIssues } from "@/server/services/search.service";
import { listProjectsForUser } from "@/server/services/project.service";
import { EmptyState, PageHeader } from "@/components/ui/PageHeader";
import { projectBadgeStyle } from "@/lib/project-tone";
import type { StatusCategory } from "@/lib/constants";

export const metadata = { title: "แดชบอร์ด · แพลนเอง" };

const CATEGORY_DOT: Record<StatusCategory, string> = {
  TODO: "bg-muted",
  IN_PROGRESS: "bg-accent",
  DONE: "bg-pipe",
};

/** ตัวเลขสรุปหนึ่งช่อง — ตัวเลขใหญ่เป็นฟอนต์พิกเซล ป้ายกำกับเป็นไทย */
function StatTile({
  value,
  label,
  tone,
}: {
  value: number;
  label: string;
  tone: string;
}) {
  return (
    <div className="block-edge flex flex-col border-[3px] border-border-strong bg-surface">
      {/* แถบสีบนหัว — ตัวเดียวกับการ์ดในหน้ารายงาน ให้สองหน้าอ่านเหมือนกัน */}
      <span aria-hidden className="h-1.5 w-full" style={{ background: tone }} />
      <div className="flex flex-col gap-1 px-4 py-3">
        <span
          className="font-pixel text-3xl leading-none"
          style={{ color: tone }}
        >
          {value}
        </span>
        <span className="text-xs text-muted">{label}</span>
      </div>
    </div>
  );
}

export default async function DashboardPage() {
  const { userId } = await requireUser();
  const session = await auth();
  const who = session?.user?.name ?? session?.user?.email ?? "ผู้ใช้";

  const [myWork, projects] = await Promise.all([
    // งานที่มอบหมายให้ฉัน (ที่ยังไม่เสร็จ) ข้ามทุกโปรเจกต์
    advancedSearchIssues(
      userId,
      { assigneeIds: [userId], statusCategories: ["TODO", "IN_PROGRESS"] },
      50,
    ),
    listProjectsForUser(userId),
  ]);

  const inProgress = myWork.rows.filter(
    (r) => r.statusCategory === "IN_PROGRESS",
  ).length;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <PageHeader
        title={`สวัสดี ${who}`}
        description="รวมงานที่มอบหมายให้คุณจากทุกโปรเจกต์ไว้ที่เดียว กดที่งานเพื่อเปิดรายละเอียด"
        actions={
          <Link
            href="/projects/new"
            className="btn-block border-[3px] border-border-strong bg-accent px-4 py-2 text-sm font-bold text-white hover:bg-accent-hover"
          >
            + สร้างโปรเจกต์
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatTile
          value={myWork.total}
          label="งานที่ยังไม่เสร็จ"
          tone="var(--coin-ink)"
        />
        <StatTile value={inProgress} label="กำลังทำอยู่" tone="var(--accent)" />
        <StatTile
          value={projects.length}
          label="โปรเจกต์ที่คุณอยู่"
          tone="var(--brick)"
        />
      </div>

      {/* งานของฉัน */}
      <section className="flex flex-col gap-2">
        <h2 className="pixel-label text-muted">my work ({myWork.total})</h2>
        {myWork.rows.length === 0 ? (
          <EmptyState
            title="ยังไม่มีงานที่มอบหมายให้คุณ"
            hint="เมื่อมีคนมอบหมายงานให้ งานจะมาโผล่ที่นี่ ระหว่างนี้เปิดบอร์ดของโปรเจกต์เพื่อดูงานทั้งหมดได้"
          />
        ) : (
          <ul className="border-[3px] border-border-strong bg-surface">
            {myWork.rows.map((r, idx) => (
              <li
                key={r.key}
                className={idx > 0 ? "border-t border-border" : undefined}
              >
                <Link
                  href={`/projects/${r.projectKey}/issues/${r.key}`}
                  className="flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-surface-hover"
                >
                  <span
                    className={`h-2.5 w-2.5 shrink-0 ${CATEGORY_DOT[r.statusCategory]}`}
                    title={r.statusCategory}
                  />
                  <span className="text-base" title={r.typeName}>
                    {r.typeIcon}
                  </span>
                  <span className="font-pixel text-xs text-muted">{r.key}</span>
                  <span className="flex-1 truncate">{r.summary}</span>
                  {/* ป้ายโปรเจกต์ใช้สีประจำโปรเจกต์ — รายการนี้รวมงานข้ามโปรเจกต์
                      ถ้าป้ายเทาเหมือนกันหมดจะแยกไม่ออกว่างานไหนของที่ไหน */}
                  <span
                    className="pixel-label shrink-0 border px-2 py-0.5"
                    style={projectBadgeStyle(r.projectKey)}
                  >
                    {r.projectKey}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* โปรเจกต์ของฉัน */}
      <section className="flex flex-col gap-2">
        <h2 className="pixel-label text-muted">
          my projects ({projects.length})
        </h2>
        {projects.length === 0 ? (
          <EmptyState
            title="ยังไม่มีโปรเจกต์"
            hint="โปรเจกต์คือที่เก็บงานของทีมหนึ่งชุด มีบอร์ด backlog และรายงานของตัวเอง"
            action={
              <Link
                href="/projects/new"
                className="btn-block border-[3px] border-border-strong bg-accent px-5 py-2 text-sm font-bold text-white hover:bg-accent-hover"
              >
                สร้างโปรเจกต์แรก
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <Link
                key={p.key}
                href={`/projects/${p.key}/board`}
                className="block-edge flex items-center gap-3 border-[3px] border-border-strong bg-surface px-4 py-3 transition-colors hover:bg-surface-hover"
              >
                <span
                  className="pixel-label flex h-9 w-9 shrink-0 items-center justify-center border"
                  style={projectBadgeStyle(p.key)}
                >
                  {p.key.slice(0, 2)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{p.name}</p>
                  <p className="truncate font-pixel text-xs text-muted">
                    {p.key}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

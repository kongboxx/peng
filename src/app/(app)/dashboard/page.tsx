import Link from "next/link";

import { requireUser } from "@/server/auth/session";
import { auth } from "@/server/auth/auth";
import { advancedSearchIssues } from "@/server/services/search.service";
import { listProjectsForUser } from "@/server/services/project.service";
import type { StatusCategory } from "@/lib/constants";

export const metadata = { title: "แดชบอร์ด · แพลนเอง" };

const CATEGORY_DOT: Record<StatusCategory, string> = {
  TODO: "bg-muted",
  IN_PROGRESS: "bg-accent",
  DONE: "bg-[#22a06b]",
};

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

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">สวัสดี {who} 👋</h1>
        <p className="text-sm text-muted">นี่คืองานและโปรเจกต์ของคุณ</p>
      </div>

      {/* งานของฉัน */}
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
          งานของฉัน ({myWork.total})
        </h2>
        {myWork.rows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-surface px-4 py-8 text-center text-sm text-muted">
            ยังไม่มีงานที่มอบหมายให้คุณ 🎉
          </div>
        ) : (
          <ul className="overflow-hidden rounded-2xl border-2 border-border">
            {myWork.rows.map((r, idx) => (
              <li
                key={r.key}
                className={idx > 0 ? "border-t border-border" : undefined}
              >
                <Link
                  href={`/projects/${r.projectKey}/issues/${r.key}`}
                  className="flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-surface"
                >
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${CATEGORY_DOT[r.statusCategory]}`}
                    title={r.statusCategory}
                  />
                  <span className="text-base" title={r.typeName}>
                    {r.typeIcon}
                  </span>
                  <span className="font-mono text-xs text-muted">{r.key}</span>
                  <span className="flex-1 truncate">{r.summary}</span>
                  <span className="shrink-0 rounded bg-surface-hover px-2 py-0.5 text-xs text-muted">
                    {r.projectKey}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* โปรเจกต์ของฉัน */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
            โปรเจกต์ของฉัน ({projects.length})
          </h2>
          <Link
            href="/projects/new"
            className="text-sm text-accent hover:underline"
          >
            + สร้างโปรเจกต์
          </Link>
        </div>
        {projects.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-surface px-4 py-8 text-center text-sm text-muted">
            ยังไม่มีโปรเจกต์ —{" "}
            <Link href="/projects/new" className="text-accent hover:underline">
              สร้างโปรเจกต์แรก
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <Link
                key={p.key}
                href={`/projects/${p.key}/board`}
                className="flex items-center gap-3 rounded-2xl border-2 border-border bg-surface px-4 py-3 transition-colors hover:border-accent hover:bg-surface-hover"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-accent/15 text-xs font-bold uppercase text-accent">
                  {p.key.slice(0, 2)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{p.name}</p>
                  <p className="truncate font-mono text-xs text-muted">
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

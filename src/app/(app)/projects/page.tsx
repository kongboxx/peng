import Link from "next/link";

import { requireUser } from "@/server/auth/session";
import { listProjectsForUser } from "@/server/services/project.service";
import { EmptyState, PageHeader } from "@/components/ui/PageHeader";
import { projectBadgeStyle } from "@/lib/project-tone";

export const metadata = { title: "โปรเจกต์ · แพลนเอง" };

export default async function ProjectsPage() {
  const { userId } = await requireUser();
  const projects = await listProjectsForUser(userId);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <PageHeader
        title="โปรเจกต์ทั้งหมด"
        tone="var(--brick)"
        description="ทุกโปรเจกต์ที่คุณเป็นสมาชิกอยู่ กดที่โปรเจกต์เพื่อเข้าบอร์ดของทีมนั้น"
        actions={
          <Link
            href="/projects/new"
            className="btn-block border-[3px] border-border-strong bg-accent px-4 py-2 text-sm font-bold text-white hover:bg-accent-hover"
          >
            + สร้างโปรเจกต์
          </Link>
        }
      />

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
    </div>
  );
}

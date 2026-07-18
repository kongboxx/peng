import Link from "next/link";

import { requireUser } from "@/server/auth/session";
import { listProjectsForUser } from "@/server/services/project.service";

export const metadata = { title: "โปรเจกต์ · แพลนเอง" };

export default async function ProjectsPage() {
  const { userId } = await requireUser();
  const projects = await listProjectsForUser(userId);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">โปรเจกต์</h1>
        <Link
          href="/projects/new"
          className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background"
        >
          + สร้างโปรเจกต์
        </Link>
      </div>

      {projects.length === 0 ? (
        <p className="text-foreground/60">
          ยังไม่มีโปรเจกต์ — เริ่มด้วยการสร้างโปรเจกต์แรกของคุณ
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {projects.map((p) => (
            <li key={p.key}>
              <Link
                href={`/projects/${p.key}`}
                className="flex items-center gap-3 rounded-lg border border-foreground/10 px-4 py-3 hover:bg-foreground/5"
              >
                <span className="rounded bg-foreground/10 px-2 py-1 text-xs font-pixel">
                  {p.key}
                </span>
                <span className="font-medium">{p.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

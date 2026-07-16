import Link from "next/link";

import { requireUser } from "@/server/auth/session";
import { getProjectForUser } from "@/server/services/project.service";
import { listIssuesForProject } from "@/server/services/issue.service";
import { can, roleAtLeast } from "@/server/auth/rbac";

interface Props {
  params: Promise<{ projectKey: string }>;
}

export default async function ProjectOverviewPage({ params }: Props) {
  const { projectKey } = await params;
  const { userId } = await requireUser();
  const { project, role } = await getProjectForUser(projectKey, userId);
  const issues = await listIssuesForProject(projectKey, userId);
  const statusName = new Map(
    project.workflow.statuses.map((s) => [s._id.toString(), s.name]),
  );
  const typeIcon = new Map(
    project.issueTypes.map((t) => [t._id.toString(), t.icon]),
  );
  const canCreateIssue = can(role, "issue:write");
  const canSettings = roleAtLeast(role, "Manager");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="rounded bg-foreground/10 px-2 py-1 text-xs font-mono">
              {project.key}
            </span>
            <h1 className="text-2xl font-semibold">{project.name}</h1>
          </div>
          {project.description && (
            <p className="text-foreground/60">{project.description}</p>
          )}
          <p className="text-xs text-foreground/50">บทบาทของคุณ: {role}</p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/projects/${project.key}/board`}
            className="rounded-md border border-foreground/20 px-4 py-2 text-sm hover:bg-foreground/5"
          >
            Board
          </Link>
          <Link
            href={`/projects/${project.key}/backlog`}
            className="rounded-md border border-foreground/20 px-4 py-2 text-sm hover:bg-foreground/5"
          >
            Backlog
          </Link>
          {canCreateIssue && (
            <Link
              href={`/projects/${project.key}/issues/new`}
              className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background"
            >
              + สร้าง Issue
            </Link>
          )}
          {canSettings && (
            <Link
              href={`/projects/${project.key}/settings`}
              className="rounded-md border border-foreground/20 px-4 py-2 text-sm hover:bg-foreground/5"
            >
              ตั้งค่า
            </Link>
          )}
        </div>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-foreground/70">Workflow</h2>
        <div className="flex flex-wrap gap-2">
          {project.workflow.statuses
            .sort((a, b) => a.order - b.order)
            .map((s) => (
              <span
                key={s._id.toString()}
                className="rounded-full border border-foreground/15 px-3 py-1 text-sm"
              >
                {s.name}
              </span>
            ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-foreground/70">
          งานทั้งหมด ({issues.length})
        </h2>
        {issues.length === 0 ? (
          <p className="text-sm text-foreground/50">
            ยังไม่มีงาน — กด “สร้าง Issue” เพื่อเริ่ม
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {issues.map((i) => (
              <li key={i.key}>
                <Link
                  href={`/projects/${project.key}/issues/${i.key}`}
                  className="flex items-center gap-2 rounded-md border border-foreground/10 px-3 py-2 text-sm hover:bg-foreground/5"
                >
                  <span>{typeIcon.get(i.typeId.toString())}</span>
                  <span className="font-mono text-xs text-foreground/50">
                    {i.key}
                  </span>
                  <span className="flex-1">{i.summary}</span>
                  <span className="rounded-full border border-foreground/15 px-2 py-0.5 text-xs">
                    {statusName.get(i.statusId.toString())}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

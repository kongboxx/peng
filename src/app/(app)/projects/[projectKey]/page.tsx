import Link from "next/link";

import { requireUser } from "@/server/auth/session";
import { getProjectForUser } from "@/server/services/project.service";
import { listIssuesForProject } from "@/server/services/issue.service";
import { can } from "@/server/auth/rbac";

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

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div className="flex items-start justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <span className="rounded bg-surface-hover px-2 py-0.5 font-mono text-xs text-muted">
              {project.key}
            </span>
            <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted">
              {role}
            </span>
          </div>
          <h1 className="text-2xl font-semibold">{project.name}</h1>
          {project.description && (
            <p className="text-sm text-muted">{project.description}</p>
          )}
        </div>
        {canCreateIssue && (
          <Link
            href={`/projects/${project.key}/issues/new`}
            className="shrink-0 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            + {"สร้างงาน"}
          </Link>
        )}
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
          Workflow
        </h2>
        <div className="flex flex-wrap items-center gap-1.5">
          {project.workflow.statuses
            .sort((a, b) => a.order - b.order)
            .map((s, idx, arr) => (
              <span
                key={s._id.toString()}
                className="flex items-center gap-1.5"
              >
                <span className="rounded border border-border bg-surface px-2.5 py-1 text-sm">
                  {s.name}
                </span>
                {idx < arr.length - 1 && <span className="text-muted">→</span>}
              </span>
            ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
          งานทั้งหมด ({issues.length})
        </h2>
        {issues.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-surface px-4 py-10 text-center text-sm text-muted">
            ยังไม่มีงาน — กด “สร้างงาน” เพื่อเริ่ม
          </div>
        ) : (
          <ul className="overflow-hidden rounded-lg border border-border">
            {issues.map((i, idx) => (
              <li
                key={i.key}
                className={idx > 0 ? "border-t border-border" : undefined}
              >
                <Link
                  href={`/projects/${project.key}/issues/${i.key}`}
                  className="flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-surface"
                >
                  <span className="text-base">
                    {typeIcon.get(i.typeId.toString())}
                  </span>
                  <span className="font-mono text-xs text-muted">{i.key}</span>
                  <span className="flex-1 truncate">{i.summary}</span>
                  <span className="rounded-full bg-surface-hover px-2.5 py-0.5 text-xs text-muted">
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

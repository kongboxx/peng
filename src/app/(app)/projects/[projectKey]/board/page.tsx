import Link from "next/link";

import { requireUser } from "@/server/auth/session";
import {
  getProjectForUser,
  getMemberOptions,
} from "@/server/services/project.service";
import { getBoardForProject } from "@/server/services/board.service";
import { can } from "@/server/auth/rbac";
import BoardClient from "@/components/board/BoardClient";

interface Props {
  params: Promise<{ projectKey: string }>;
}

export default async function BoardPage({ params }: Props) {
  const { projectKey } = await params;
  const { userId } = await requireUser();
  const { project, role } = await getProjectForUser(projectKey, userId);
  const board = await getBoardForProject(projectKey, userId);
  const members = await getMemberOptions(project);

  const typeIcons: Record<string, string> = {};
  for (const t of project.issueTypes) {
    typeIcons[t._id.toString()] = t.icon ?? "•";
  }
  const memberLabels: Record<string, string> = {};
  for (const m of members) memberLabels[m.id] = m.label;

  const canTransition = can(role, "issue:transition");
  const canCreateIssue = can(role, "issue:write");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="rounded bg-foreground/10 px-2 py-1 text-xs font-mono">
              {project.key}
            </span>
            <h1 className="text-2xl font-semibold">Board</h1>
          </div>
          <p className="text-xs text-foreground/50">
            {canTransition
              ? "ลากการ์ดข้ามคอลัมน์เพื่อเปลี่ยนสถานะ"
              : "คุณมีสิทธิ์ดูอย่างเดียว (ลากไม่ได้)"}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/projects/${project.key}`}
            className="rounded-md border border-foreground/20 px-4 py-2 text-sm hover:bg-foreground/5"
          >
            ← ภาพรวม
          </Link>
          {canCreateIssue && (
            <Link
              href={`/projects/${project.key}/issues/new`}
              className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background"
            >
              + สร้าง Issue
            </Link>
          )}
        </div>
      </div>

      <BoardClient
        projectKey={project.key}
        columns={board.columns}
        typeIcons={typeIcons}
        memberLabels={memberLabels}
        canTransition={canTransition}
      />
    </div>
  );
}

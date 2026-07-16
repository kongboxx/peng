import Link from "next/link";

import { requireUser } from "@/server/auth/session";
import { getBacklogView } from "@/server/services/backlog.service";
import { can } from "@/server/auth/rbac";
import BacklogClient from "@/components/backlog/BacklogClient";

interface Props {
  params: Promise<{ projectKey: string }>;
}

export default async function BacklogPage({ params }: Props) {
  const { projectKey } = await params;
  const { userId } = await requireUser();
  const view = await getBacklogView(projectKey, userId);

  const canRank = can(view.role, "backlog:rank");
  const canManageSprint = can(view.role, "sprint:manage");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="rounded bg-foreground/10 px-2 py-1 text-xs font-mono">
              {view.projectKey}
            </span>
            <h1 className="text-2xl font-semibold">Backlog</h1>
          </div>
          <p className="text-xs text-foreground/50">
            {canRank
              ? "ลากจัดลำดับงาน · ลากเข้า/ออก sprint · คลิกตัวเลขเพื่อแก้ story points"
              : "คุณมีสิทธิ์ดูอย่างเดียว"}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/projects/${view.projectKey}/board`}
            className="rounded-md border border-foreground/20 px-4 py-2 text-sm hover:bg-foreground/5"
          >
            Board
          </Link>
          <Link
            href={`/projects/${view.projectKey}`}
            className="rounded-md border border-foreground/20 px-4 py-2 text-sm hover:bg-foreground/5"
          >
            ← ภาพรวม
          </Link>
        </div>
      </div>

      <BacklogClient
        projectKey={view.projectKey}
        sprints={view.sprints}
        backlog={view.backlog}
        typeIcons={view.typeIcons}
        canRank={canRank}
        canManageSprint={canManageSprint}
      />
    </div>
  );
}

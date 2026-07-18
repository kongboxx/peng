import Link from "next/link";

import { requireUser } from "@/server/auth/session";
import { PageHeader } from "@/components/ui/PageHeader";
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
      <PageHeader
        title="Backlog"
        tone="var(--coin-ink)"
        description={
          canRank
            ? "กองงานที่ยังไม่ได้ลงมือ — ลากการ์ดขึ้นลงเพื่อจัดลำดับความสำคัญ ลากเข้า sprint เพื่อเลือกงานรอบนี้ คลิกการ์ดเพื่อเปิดรายละเอียด และคลิกตัวเลขท้ายการ์ดเพื่อแก้ story points"
            : "กองงานที่ยังไม่ได้ลงมือ — คุณมีสิทธิ์ดูอย่างเดียว"
        }
        breadcrumb={
          <>
            <Link
              href={`/projects/${view.projectKey}`}
              className="hover:text-foreground hover:underline"
            >
              {view.projectKey}
            </Link>
            <span>/</span>
            <span>Backlog</span>
          </>
        }
      />

      <BacklogClient
        projectKey={view.projectKey}
        sprints={view.sprints}
        backlog={view.backlog}
        typeIcons={view.typeIcons}
        statusNames={view.statusNames}
        issueTypes={view.issueTypes}
        members={view.members}
        defaultTypeId={view.defaultTypeId}
        canRank={canRank}
        canCreateIssue={can(view.role, "issue:write")}
        canManageSprint={canManageSprint}
        nextSprintName={view.nextSprintName}
      />
    </div>
  );
}

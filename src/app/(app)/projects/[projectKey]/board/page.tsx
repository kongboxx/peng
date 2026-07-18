import { requireUser } from "@/server/auth/session";
import {
  getProjectForUser,
  getMemberDirectory,
} from "@/server/services/project.service";
import { ISSUE_LEVEL } from "@/lib/constants";
import { getBoardForProject } from "@/server/services/board.service";
import { listSavedFilters } from "@/server/services/saved-filter.service";
import { can, roleAtLeast } from "@/server/auth/rbac";
import BoardClient from "@/components/board/BoardClient";

interface Props {
  params: Promise<{ projectKey: string }>;
}

export default async function BoardPage({ params }: Props) {
  const { projectKey } = await params;
  const { userId } = await requireUser();
  const { project, role } = await getProjectForUser(projectKey, userId);
  const board = await getBoardForProject(projectKey, userId);
  const directory = await getMemberDirectory(project);
  const savedFilters = await listSavedFilters(projectKey, userId);

  const typeIcons: Record<string, string> = {};
  const typeNames: Record<string, string> = {};
  for (const t of project.issueTypes) {
    typeIcons[t._id.toString()] = t.icon ?? "•";
    typeNames[t._id.toString()] = t.name;
  }
  const memberNames: Record<string, string> = {};
  const memberImages: Record<string, string | null> = {};
  for (const m of directory) {
    memberNames[m.id] = m.name;
    memberImages[m.id] = m.image;
  }

  const canTransition = can(role, "issue:transition");
  const canCreateIssue = can(role, "issue:write");
  const canManageColumns = roleAtLeast(role, "Manager");
  const canManageSprint = can(role, "sprint:manage");

  // ชนิดงาน default สำหรับ quick-add — ตัวแรกระดับ STANDARD (Story/Task) ไม่งั้นตัวแรกสุด
  const defaultType =
    project.issueTypes.find((t) => t.level === ISSUE_LEVEL.STANDARD) ??
    project.issueTypes[0];
  const defaultTypeId = defaultType?._id.toString() ?? "";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="rounded bg-foreground/10 px-2 py-1 text-xs font-pixel">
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
      </div>

      <BoardClient
        projectKey={project.key}
        columns={board.columns}
        boardType={board.boardType}
        activeSprint={board.activeSprint}
        typeIcons={typeIcons}
        typeNames={typeNames}
        memberNames={memberNames}
        memberImages={memberImages}
        canTransition={canTransition}
        canCreateIssue={canCreateIssue}
        canManageColumns={canManageColumns}
        canManageSprint={canManageSprint}
        defaultTypeId={defaultTypeId}
        savedFilters={savedFilters}
      />
    </div>
  );
}

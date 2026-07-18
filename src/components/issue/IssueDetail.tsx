import Link from "next/link";

import { requireUser } from "@/server/auth/session";
import {
  getProjectForUser,
  getMemberOptions,
  getMemberDirectory,
} from "@/server/services/project.service";
import { getIssueForUser } from "@/server/services/issue.service";
import { listSubtasks, getParentRef } from "@/server/services/subtask.service";
import { listLinksForIssue } from "@/server/services/issue-link.service";
import { listCommentsForIssue } from "@/server/services/comment.service";
import { listActivityViewForIssue } from "@/server/services/activity.service";
import { can } from "@/server/auth/rbac";
import { ISSUE_LEVEL } from "@/lib/constants";
import { resolveLocale } from "@/i18n/request";
import { EditIssueForm } from "@/components/issue/EditIssueForm";
import type { CustomFieldView } from "@/components/issue/types";
import { SubtaskChecklist } from "@/components/issue/SubtaskChecklist";
import { LinksPanel } from "@/components/issue/LinksPanel";
import { IssueDiscussion } from "@/components/issue/IssueDiscussion";

/**
 * เนื้อหารายละเอียดงาน (breadcrumb + ฟอร์มแก้ไข + งานย่อย/ลิงก์/สนทนา).
 * ใช้ร่วมกันทั้งหน้าเต็ม (issues/[issueKey]) และ slide-over ที่ intercept มาจากบอร์ด/ลิสต์.
 */
export async function IssueDetail({
  projectKey,
  issueKey,
}: {
  projectKey: string;
  issueKey: string;
}) {
  const { userId } = await requireUser();
  const { issue, role } = await getIssueForUser(issueKey, userId);
  const { project } = await getProjectForUser(projectKey, userId);
  const members = await getMemberOptions(project);
  const [directory, comments, activity, links, locale] = await Promise.all([
    getMemberDirectory(project),
    listCommentsForIssue(issue.key, userId),
    listActivityViewForIssue(issue._id, 100),
    listLinksForIssue(issue, project),
    resolveLocale(),
  ]);

  const type = project.issueTypes.find(
    (t) => t._id.toString() === issue.typeId.toString(),
  );
  const status = project.workflow.statuses.find(
    (s) => s._id.toString() === issue.statusId.toString(),
  );
  const canEdit = can(role, "issue:write");

  // ผู้ติดตาม (FR-015) — map id → ชื่อจากทำเนียบสมาชิก
  const nameById = new Map(directory.map((m) => [m.id, m.name]));
  const watchers = (issue.watchers ?? []).map((w) => {
    const id = w.toString();
    return { id, name: nameById.get(id) ?? "ผู้ใช้" };
  });
  // วันเริ่ม/กำหนดส่งในรูป yyyy-MM-dd (ค่าเริ่มต้นของ input type=date)
  const startDateStr = issue.startDate
    ? new Date(issue.startDate).toISOString().slice(0, 10)
    : undefined;
  const dueDateStr = issue.dueDate
    ? new Date(issue.dueDate).toISOString().slice(0, 10)
    : undefined;

  const customFields: CustomFieldView[] = [...(project.customFields ?? [])]
    .sort((a, b) => a.order - b.order)
    .map((f) => ({
      id: f._id.toString(),
      name: f.name,
      type: f.type,
      required: f.required,
      options: f.options.map((o) => ({ id: o._id.toString(), label: o.label })),
    }));

  // งานย่อย (D3) — เฉพาะงานระดับ STANDARD (Story/Task/Bug) ที่มี subtask เป็นลูกได้
  const canHaveSubtasks = type?.level === ISSUE_LEVEL.STANDARD;
  const subtasks = canHaveSubtasks
    ? await listSubtasks(issue._id, project)
    : [];
  // งานหลักของงานนี้ (ถ้าเป็นงานย่อย/งานใต้ Epic) — ให้เห็นความเชื่อมโยงขาขึ้นด้วย
  const parent = await getParentRef(issue.parentId, project);

  const issueTypeOptions = project.issueTypes.map((t) => ({
    id: t._id.toString(),
    name: t.name,
    icon: t.icon,
  }));

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link
          href={`/projects/${project.key}`}
          className="text-muted hover:text-foreground hover:underline"
        >
          {project.key}
        </Link>
        <span className="text-muted">/</span>
        <span className="font-pixel text-xs text-muted">{issue.key}</span>
        <span className="inline-flex items-center gap-1 rounded border border-border bg-surface px-2 py-0.5 text-xs">
          {type?.icon} {type?.name}
        </span>
        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
          {status?.name}
        </span>
      </div>

      {/* แถบงานหลัก — งานย่อยต้องบอกได้ว่าตัวเองห้อยอยู่ใต้ใคร ไม่งั้นเปิดจาก
          ลิงก์ตรง ๆ แล้วมองไม่ออกเลยว่าเชื่อมกับอะไร */}
      {parent && (
        <Link
          href={`/projects/${project.key}/issues/${parent.key}`}
          className="flex items-center gap-2 border-l-[6px] border-accent bg-accent-soft px-3 py-2 text-sm transition-colors hover:bg-surface-hover"
        >
          <span className="shrink-0 text-xs font-semibold text-muted">
            งานหลัก
          </span>
          <span className="shrink-0">{parent.typeIcon}</span>
          <span className="shrink-0 font-pixel text-xs text-muted">
            {parent.key}
          </span>
          <span className="min-w-0 flex-1 truncate">{parent.summary}</span>
        </Link>
      )}

      <EditIssueForm
        projectKey={project.key}
        issueKey={issue.key}
        version={issue.version}
        typeId={issue.typeId.toString()}
        issueTypes={issueTypeOptions}
        summary={issue.summary}
        description={issue.description}
        priority={issue.priority}
        storyPoints={issue.storyPoints}
        assigneeId={issue.assigneeId ? issue.assigneeId.toString() : null}
        labels={issue.labels}
        startDate={startDateStr}
        dueDate={dueDateStr}
        members={members}
        watchers={watchers}
        currentUserId={userId}
        currentUserName={nameById.get(userId) ?? "คุณ"}
        canEdit={canEdit}
        customFields={customFields}
        customFieldValues={issue.customFields ?? {}}
      >
        {canHaveSubtasks && (
          <SubtaskChecklist
            projectKey={project.key}
            parentKey={issue.key}
            initial={subtasks}
            canCreate={canEdit}
            canToggle={can(role, "issue:transition")}
          />
        )}
        <LinksPanel
          projectKey={project.key}
          currentKey={issue.key}
          initialLinks={links}
          canEdit={canEdit}
        />
        <IssueDiscussion
          issueKey={issue.key}
          currentUserId={userId}
          canComment={can(role, "comment:write")}
          members={directory}
          initialComments={comments}
          activity={activity}
          locale={locale}
        />
      </EditIssueForm>
    </div>
  );
}

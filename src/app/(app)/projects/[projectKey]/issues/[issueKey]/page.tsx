import Link from "next/link";

import { requireUser } from "@/server/auth/session";
import {
  getProjectForUser,
  getMemberOptions,
  getMemberDirectory,
} from "@/server/services/project.service";
import { getIssueForUser } from "@/server/services/issue.service";
import { listCommentsForIssue } from "@/server/services/comment.service";
import { listActivityViewForIssue } from "@/server/services/activity.service";
import { can } from "@/server/auth/rbac";
import { resolveLocale } from "@/i18n/request";
import { EditIssueForm } from "@/components/issue/EditIssueForm";
import { IssueDiscussion } from "@/components/issue/IssueDiscussion";

interface Props {
  params: Promise<{ projectKey: string; issueKey: string }>;
}

export default async function IssueDetailPage({ params }: Props) {
  const { projectKey, issueKey } = await params;
  const { userId } = await requireUser();
  const { issue, role } = await getIssueForUser(issueKey, userId);
  const { project } = await getProjectForUser(projectKey, userId);
  const members = await getMemberOptions(project);
  const [directory, comments, activity, locale] = await Promise.all([
    getMemberDirectory(project),
    listCommentsForIssue(issue.key, userId),
    listActivityViewForIssue(issue._id, 100),
    resolveLocale(),
  ]);

  const type = project.issueTypes.find(
    (t) => t._id.toString() === issue.typeId.toString(),
  );
  const status = project.workflow.statuses.find(
    (s) => s._id.toString() === issue.statusId.toString(),
  );
  const canEdit = can(role, "issue:write");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link
          href={`/projects/${project.key}`}
          className="text-sm text-foreground/50 underline"
        >
          ← กลับไปโปรเจกต์ {project.key}
        </Link>
        <div className="flex items-center gap-2">
          <span className="rounded bg-foreground/10 px-2 py-1 text-xs font-mono">
            {issue.key}
          </span>
          <span className="text-sm text-foreground/60">
            {type?.icon} {type?.name}
          </span>
          <span className="rounded-full border border-foreground/15 px-2 py-0.5 text-xs">
            {status?.name}
          </span>
        </div>
        <h1 className="text-2xl font-semibold">{issue.summary}</h1>
      </div>

      <EditIssueForm
        projectKey={project.key}
        issueKey={issue.key}
        version={issue.version}
        summary={issue.summary}
        description={issue.description}
        priority={issue.priority}
        storyPoints={issue.storyPoints}
        assigneeId={issue.assigneeId ? issue.assigneeId.toString() : null}
        labels={issue.labels}
        members={members}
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
    </div>
  );
}

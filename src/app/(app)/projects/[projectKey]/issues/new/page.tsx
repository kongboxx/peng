import Link from "next/link";
import { redirect } from "next/navigation";

import { requireUser } from "@/server/auth/session";
import {
  getProjectForUser,
  getMemberOptions,
} from "@/server/services/project.service";
import { listIssuesForProject } from "@/server/services/issue.service";
import { can } from "@/server/auth/rbac";
import { ISSUE_LEVEL } from "@/lib/constants";
import { NewIssueForm } from "@/components/issue/NewIssueForm";
import type { CustomFieldView } from "@/components/issue/types";

interface Props {
  params: Promise<{ projectKey: string }>;
  searchParams: Promise<{ type?: string }>;
}

export default async function NewIssuePage({ params, searchParams }: Props) {
  const { projectKey } = await params;
  const { type } = await searchParams;
  const { userId } = await requireUser();
  const { project, role } = await getProjectForUser(projectKey, userId);
  // ไม่มีสิทธิ์สร้าง issue → เด้งกลับหน้าโปรเจกต์ (backend กันอีกชั้นที่ createIssue)
  if (!can(role, "issue:write")) redirect(`/projects/${project.key}`);
  const issues = await listIssuesForProject(projectKey, userId);
  const members = await getMemberOptions(project);

  const levelByType = new Map(
    project.issueTypes.map((t) => [t._id.toString(), t.level]),
  );
  // parent เลือกได้เฉพาะงานที่ไม่ใช่ Subtask (level >= 2)
  const parents = issues
    .filter((i) => (levelByType.get(i.typeId.toString()) ?? 0) >= 2)
    .map((i) => ({ id: i._id.toString(), label: `${i.key} · ${i.summary}` }));

  const issueTypes = project.issueTypes.map((t) => ({
    id: t._id.toString(),
    name: t.name,
    icon: t.icon,
  }));

  // ?type=epic (มาจากปุ่มบนหน้า Roadmap) → เลือกประเภทให้ล่วงหน้า
  // เทียบด้วย level เหมือนที่ roadmap.service ใช้คัด Epic ไม่ใช่เทียบชื่อ เพราะแต่ละ
  // โปรเจกต์ตั้งชื่อประเภทเองได้ ถ้าโปรเจกต์นั้นไม่มีประเภทระดับ Epic ก็ปล่อยว่างตามเดิม
  const defaultTypeId =
    type === "epic"
      ? project.issueTypes
          .find((t) => t.level === ISSUE_LEVEL.EPIC)
          ?._id.toString()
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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Link
          href={`/projects/${project.key}`}
          className="text-sm text-foreground/50 underline"
        >
          ← กลับไปโปรเจกต์ {project.key}
        </Link>
        <h1 className="text-2xl font-semibold">
          {defaultTypeId ? "สร้าง Epic ใหม่" : "สร้าง Issue ใหม่"}
        </h1>
      </div>
      <NewIssueForm
        projectKey={project.key}
        issueTypes={issueTypes}
        members={members}
        parents={parents}
        customFields={customFields}
        defaultTypeId={defaultTypeId}
      />
    </div>
  );
}

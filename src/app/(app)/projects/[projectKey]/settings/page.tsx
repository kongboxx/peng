import Link from "next/link";

import { requireUser } from "@/server/auth/session";
import { getProjectForUser } from "@/server/services/project.service";
import { roleAtLeast } from "@/server/auth/rbac";
import { EditProjectForm } from "@/components/project/EditProjectForm";
import {
  CustomFieldsManager,
  type CustomFieldRow,
} from "@/components/project/CustomFieldsManager";

interface Props {
  params: Promise<{ projectKey: string }>;
}

export default async function ProjectSettingsPage({ params }: Props) {
  const { projectKey } = await params;
  const { userId } = await requireUser();
  const { project, role } = await getProjectForUser(projectKey, userId);
  const canEdit = roleAtLeast(role, "Manager");
  const customFields: CustomFieldRow[] = [...(project.customFields ?? [])]
    .sort((a, b) => a.order - b.order)
    .map((f) => ({
      id: f._id.toString(),
      name: f.name,
      type: f.type,
      required: f.required,
      optionCount: f.options.length,
    }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Link
          href={`/projects/${project.key}`}
          className="text-sm text-foreground/50 underline"
        >
          ← กลับไปโปรเจกต์
        </Link>
        <h1 className="text-2xl font-semibold">ตั้งค่าโปรเจกต์</h1>
      </div>

      <EditProjectForm
        projectKey={project.key}
        name={project.name}
        description={project.description}
        canEdit={canEdit}
      />

      <section className="mt-4 flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-foreground/70">
          สมาชิก ({project.members.length})
        </h2>
        <ul className="text-sm text-foreground/70">
          {project.members.map((m) => (
            <li key={m.userId.toString()}>
              {m.userId.toString()} — {m.role}
            </li>
          ))}
        </ul>
        <p className="text-xs text-foreground/40">
          การจัดการสมาชิก/คอมโพเนนต์แบบละเอียดจะเพิ่มในเฟสถัดไป
        </p>
      </section>

      <CustomFieldsManager
        projectKey={project.key}
        fields={customFields}
        canEdit={canEdit}
      />
    </div>
  );
}

import { requireUser } from "@/server/auth/session";
import {
  getProjectForUser,
  getMemberDirectory,
} from "@/server/services/project.service";
import { roleAtLeast } from "@/server/auth/rbac";
import { Avatar } from "@/components/ui/Avatar";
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
  const directory = await getMemberDirectory(project);
  const memberById = new Map(directory.map((m) => [m.id, m]));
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
      <h1 className="text-2xl font-semibold">ตั้งค่าโปรเจกต์</h1>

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
        <ul className="flex flex-col gap-2">
          {project.members.map((m) => {
            const id = m.userId.toString();
            const info = memberById.get(id);
            const name = info?.name ?? id;
            return (
              <li key={id} className="flex items-center gap-2.5">
                <Avatar
                  id={id}
                  name={name}
                  image={info?.image ?? null}
                  size="sm"
                />
                <span className="text-sm font-medium">{name}</span>
                <span className="rounded bg-foreground/10 px-2 py-0.5 text-xs text-foreground/60">
                  {m.role}
                </span>
              </li>
            );
          })}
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

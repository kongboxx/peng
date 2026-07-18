import { requireUser } from "@/server/auth/session";
import {
  getProjectForUser,
  getMemberDirectory,
} from "@/server/services/project.service";
import { roleAtLeast, can } from "@/server/auth/rbac";
import { EditProjectForm } from "@/components/project/EditProjectForm";
import {
  CustomFieldsManager,
  type CustomFieldRow,
} from "@/components/project/CustomFieldsManager";
import {
  MembersManager,
  type MemberRow,
} from "@/components/project/MembersManager";
import { listProjectInvitations } from "@/server/services/invitation.service";

interface Props {
  params: Promise<{ projectKey: string }>;
}

export default async function ProjectSettingsPage({ params }: Props) {
  const { projectKey } = await params;
  const { userId } = await requireUser();
  const { project, role } = await getProjectForUser(projectKey, userId);
  const canEdit = roleAtLeast(role, "Manager");
  const canManage = can(role, "member:assignRole");
  const directory = await getMemberDirectory(project);
  const memberById = new Map(directory.map((m) => [m.id, m]));
  const memberRows: MemberRow[] = project.members.map((m) => {
    const id = m.userId.toString();
    const info = memberById.get(id);
    return {
      id,
      name: info?.name ?? id,
      image: info?.image ?? null,
      role: m.role,
    };
  });
  // ไม่โหลดคำเชิญ (มี token ติดมาด้วย) ให้ผู้ใช้ที่จัดการสมาชิกไม่ได้
  const invitations = canManage
    ? await listProjectInvitations(project.key, userId)
    : [];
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

      <MembersManager
        projectKey={project.key}
        members={memberRows}
        invitations={invitations}
        currentUserId={userId}
        canManage={canManage}
      />

      <CustomFieldsManager
        projectKey={project.key}
        fields={customFields}
        canEdit={canEdit}
      />
    </div>
  );
}

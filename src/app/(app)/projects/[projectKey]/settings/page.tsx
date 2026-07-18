import Link from "next/link";

import { requireUser } from "@/server/auth/session";
import { PageHeader, Section } from "@/components/ui/PageHeader";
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
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader
        title="ตั้งค่าโปรเจกต์"
        tone="var(--muted)"
        description="แก้ชื่อและคำอธิบายโปรเจกต์ เชิญสมาชิกพร้อมกำหนดสิทธิ์ และเพิ่มฟิลด์ของคุณเองลงในฟอร์มสร้างงาน"
        breadcrumb={
          <>
            <Link
              href={`/projects/${project.key}`}
              className="hover:text-foreground hover:underline"
            >
              {project.key}
            </Link>
            <span>/</span>
            <span>ตั้งค่า</span>
          </>
        }
      />

      <Section
        title="ข้อมูลโปรเจกต์"
        description="ชื่อที่แสดงในเมนูซ้ายและหัวบอร์ด — รหัสโปรเจกต์ (ที่นำหน้าเลขงาน) แก้ไม่ได้หลังสร้างแล้ว"
      >
        <EditProjectForm
          projectKey={project.key}
          name={project.name}
          description={project.description}
          canEdit={canEdit}
        />
      </Section>

      <Section
        title="สมาชิกและสิทธิ์"
        description="Admin จัดการได้ทุกอย่าง · Manager แก้งานและ sprint ได้ · Member แก้เฉพาะงานของตัวเอง · Viewer ดูอย่างเดียว"
      >
        <MembersManager
          projectKey={project.key}
          members={memberRows}
          invitations={invitations}
          currentUserId={userId}
          canManage={canManage}
        />
      </Section>

      <Section
        title="ฟิลด์กำหนดเอง"
        description="ช่องกรอกเพิ่มเติมที่จะไปโผล่ในฟอร์มสร้างงานและหน้ารายละเอียดของโปรเจกต์นี้ เช่น “ลูกค้า” หรือ “กำหนดส่งจริง”"
      >
        <CustomFieldsManager
          projectKey={project.key}
          fields={customFields}
          canEdit={canEdit}
        />
      </Section>
    </div>
  );
}

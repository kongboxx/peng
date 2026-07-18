import { requireUser } from "@/server/auth/session";
import { getUserProfile } from "@/server/services/profile.service";
import { ProfileForm } from "@/components/profile/ProfileForm";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata = { title: "โปรไฟล์ของฉัน" };

export default async function ProfilePage() {
  const { userId } = await requireUser();
  const profile = await getUserProfile(userId);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <PageHeader
        title="โปรไฟล์ของฉัน"
        description="ชื่อและรูปที่ตั้งไว้ตรงนี้ คือสิ่งที่เพื่อนร่วมทีมเห็นบนการ์ดงานและในรายชื่อสมาชิก"
      />

      <ProfileForm
        userId={userId}
        name={profile.name}
        email={profile.email}
        image={profile.image}
      />
    </div>
  );
}

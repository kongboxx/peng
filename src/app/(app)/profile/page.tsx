import { requireUser } from "@/server/auth/session";
import { getUserProfile } from "@/server/services/profile.service";
import { ProfileForm } from "@/components/profile/ProfileForm";

export const metadata = { title: "โปรไฟล์ของฉัน" };

export default async function ProfilePage() {
  const { userId } = await requireUser();
  const profile = await getUserProfile(userId);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">โปรไฟล์ของฉัน</h1>
        <p className="text-sm text-muted">
          จัดการชื่อที่แสดงและรูปโปรไฟล์ของคุณ
        </p>
      </div>

      <ProfileForm
        userId={userId}
        name={profile.name}
        email={profile.email}
        image={profile.image}
      />
    </div>
  );
}

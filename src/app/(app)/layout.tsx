import { redirect } from "next/navigation";

import { auth } from "@/server/auth/auth";
import { listProjectsForUser } from "@/server/services/project.service";
import { getUserProfile } from "@/server/services/profile.service";
import { resolveLocale, getDictionary } from "@/i18n/request";
import { AppShell } from "@/components/shell/AppShell";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  // defense-in-depth — proxy.ts เป็นด่านหลัก แต่กันซ้ำที่ layout ด้วย
  if (!session?.user) redirect("/?auth=login");

  const [locale, projects, profile] = await Promise.all([
    resolveLocale(),
    listProjectsForUser(session.user.id),
    getUserProfile(session.user.id),
  ]);
  const dict = await getDictionary(locale);

  const projectLinks = projects.map((p) => ({ key: p.key, name: p.name }));

  return (
    <AppShell
      projects={projectLinks}
      userId={session.user.id}
      userName={profile.name}
      userEmail={profile.email}
      userImage={profile.image}
      locale={locale}
      dict={dict}
    >
      {children}
    </AppShell>
  );
}

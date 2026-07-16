import { redirect } from "next/navigation";

import { auth } from "@/server/auth/auth";
import { logoutAction } from "@/app/(auth)/actions";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { LocaleSwitcher } from "@/components/i18n/LocaleSwitcher";
import { resolveLocale, getDictionary } from "@/i18n/request";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  // defense-in-depth — proxy.ts เป็นด่านหลัก แต่กันซ้ำที่ layout ด้วย
  if (!session?.user) redirect("/login");

  const locale = await resolveLocale();
  const dict = await getDictionary(locale);

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-center justify-between border-b border-foreground/10 px-6 py-3">
        <span className="font-semibold">{dict.app.name}</span>
        <div className="flex items-center gap-3 text-sm">
          <LocaleSwitcher current={locale} />
          <NotificationBell locale={locale} dict={dict.notifications} />
          <span className="text-foreground/60">{session.user.email}</span>
          <form action={logoutAction}>
            <button
              type="submit"
              className="rounded-md border border-foreground/20 px-3 py-1 hover:bg-foreground/5"
            >
              {dict.nav.logout}
            </button>
          </form>
        </div>
      </header>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}

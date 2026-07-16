import Link from "next/link";

import { auth } from "@/server/auth/auth";

export const metadata = { title: "แดชบอร์ด · แพลนเอง" };

export default async function DashboardPage() {
  const session = await auth();
  const who = session?.user?.name ?? session?.user?.email ?? "ผู้ใช้";

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-2xl font-semibold">แดชบอร์ด</h1>
      <p className="text-foreground/70">สวัสดี {who} 👋</p>
      <Link
        href="/projects"
        className="self-start rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background"
      >
        ไปที่โปรเจกต์ของฉัน →
      </Link>
    </div>
  );
}

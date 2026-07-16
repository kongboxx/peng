import { auth } from "@/server/auth/auth";

export const metadata = { title: "แดชบอร์ด · แพลนเอง" };

export default async function DashboardPage() {
  const session = await auth();
  const who = session?.user?.name ?? session?.user?.email ?? "ผู้ใช้";

  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-2xl font-semibold">แดชบอร์ด</h1>
      <p className="text-foreground/70">สวัสดี {who} 👋</p>
      <p className="text-sm text-foreground/50">
        M1 (Auth &amp; RBAC) พร้อมแล้ว — ต่อไปคือ M2 (Project &amp; Issue)
      </p>
    </div>
  );
}

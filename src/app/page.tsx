import Link from "next/link";

import { auth } from "@/server/auth/auth";
import { BoardIcon, BacklogIcon, ReportIcon } from "@/components/shell/icons";

export const metadata = {
  title: "แพลนเอง (Peng) — วางแผนงานสไตล์ Jira",
  description:
    "เครื่องมือวางแผนและติดตามงานสไตล์ Jira: บอร์ด, backlog และรายงานสรุปในที่เดียว",
};

const features = [
  {
    icon: BoardIcon,
    title: "บอร์ดแบบลากวาง",
    desc: "จัดการงานเป็นคอลัมน์ตามสถานะ ลากการ์ดข้ามเลนได้ทันที",
  },
  {
    icon: BacklogIcon,
    title: "Backlog & Sprint",
    desc: "จัดลำดับงาน วาง story point และวางแผนรอบการทำงาน",
  },
  {
    icon: ReportIcon,
    title: "รายงานสรุป",
    desc: "เห็นภาพรวมความคืบหน้า สถานะงาน และภาระของทีมในหน้าเดียว",
  },
];

export default async function Home() {
  const session = await auth();
  const isLoggedIn = Boolean(session?.user?.id);

  return (
    <div className="flex min-h-full flex-col">
      {/* Top bar */}
      <header className="flex h-14 shrink-0 items-center justify-between px-6 sm:px-8">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded bg-accent text-sm font-bold text-white">
            พ
          </span>
          <span className="font-semibold">แพลนเอง</span>
        </div>
        {isLoggedIn ? (
          <Link
            href="/dashboard"
            className="rounded-md border border-border px-3 py-1.5 text-sm transition-colors hover:bg-surface-hover motion-reduce:transition-none"
          >
            ไปที่แดชบอร์ด
          </Link>
        ) : (
          <Link
            href="/login"
            className="rounded-md border border-border px-3 py-1.5 text-sm transition-colors hover:bg-surface-hover motion-reduce:transition-none"
          >
            เข้าสู่ระบบ
          </Link>
        )}
      </header>

      {/* Hero */}
      <main className="flex flex-1 flex-col">
        <section className="mx-auto flex w-full max-w-3xl flex-col items-center gap-6 px-6 pt-16 pb-12 text-center sm:pt-24">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent">
            ✦ วางแผนงานสไตล์ Jira
          </span>
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            วางแผนงานทั้งทีม
            <br className="hidden sm:block" /> ให้เห็นภาพในที่เดียว
          </h1>
          <p className="max-w-xl text-base text-muted sm:text-lg">
            แพลนเอง (Peng) ช่วยให้ทีมของคุณสร้างงาน จัดบอร์ด ติดตามความคืบหน้า
            และดูรายงานสรุปได้อย่างลื่นไหล — เรียบง่ายแต่ครบเครื่อง
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            {isLoggedIn ? (
              <Link
                href="/dashboard"
                className="rounded-md bg-accent px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover motion-reduce:transition-none"
              >
                เข้าสู่แดชบอร์ด
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-md bg-accent px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover motion-reduce:transition-none"
                >
                  เข้าสู่ระบบ
                </Link>
                <Link
                  href="/register"
                  className="rounded-md border border-border px-6 py-2.5 text-sm font-medium transition-colors hover:bg-surface-hover motion-reduce:transition-none"
                >
                  สมัครใช้งานฟรี
                </Link>
              </>
            )}
          </div>
        </section>

        {/* Features */}
        <section className="mx-auto grid w-full max-w-4xl gap-4 px-6 pb-20 sm:grid-cols-3">
          {features.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-md bg-accent-soft text-accent">
                <Icon className="h-5 w-5" />
              </span>
              <h2 className="font-semibold">{title}</h2>
              <p className="text-sm text-muted">{desc}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-border px-6 py-5 text-center text-xs text-muted">
        แพลนเอง (Peng) · เครื่องมือวางแผนงานสำหรับทีม
      </footer>
    </div>
  );
}

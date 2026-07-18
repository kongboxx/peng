import Link from "next/link";

import { auth } from "@/server/auth/auth";
import { BoardIcon, BacklogIcon, ReportIcon } from "@/components/shell/icons";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { AuthModal } from "@/components/auth/AuthModal";
import { LoginForm } from "@/components/auth/LoginForm";
import { RegisterForm } from "@/components/auth/RegisterForm";

export const metadata = {
  title: "แพลนเอง (Peng) — วางแผนงานสไตล์ Jira",
  description:
    "เครื่องมือวางแผนและติดตามงานสไตล์ Jira: บอร์ด, backlog และรายงานสรุปในที่เดียว",
};

const features = [
  {
    icon: BoardIcon,
    title: "บอร์ดแบบลากวาง",
    desc: "ลากการ์ดข้ามคอลัมน์ เห็นสถานะทุกงานของทีมในพริบตา",
  },
  {
    icon: BacklogIcon,
    title: "Backlog & Sprint",
    desc: "จัดลำดับความสำคัญ วาง story point แล้วปิด sprint ได้ตามจริง",
  },
  {
    icon: ReportIcon,
    title: "รายงานสรุป",
    desc: "ความคืบหน้า สถานะงาน และภาระของทีม สรุปให้ในหน้าเดียว",
  },
];

interface Props {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function Home({ searchParams }: Props) {
  const [session, sp] = await Promise.all([auth(), searchParams]);
  const isLoggedIn = Boolean(session?.user?.id);
  const googleEnabled = Boolean(
    process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
  );
  const showLogin = !isLoggedIn && sp.auth === "login";
  const showRegister = !isLoggedIn && sp.auth === "register";
  // ปลายทางหลังล็อกอิน (เช่น /invite/<token>) — validate จริงตอน signIn()
  // ใน (auth)/actions.ts (safeRedirectTarget) ที่นี่แค่ส่งผ่านดิบ ๆ
  const next = typeof sp.next === "string" ? sp.next : undefined;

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
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {isLoggedIn ? (
            <Link
              href="/dashboard"
              className="rounded-md border border-border px-3 py-1.5 text-sm transition-colors hover:bg-surface-hover motion-reduce:transition-none"
            >
              ไปที่แดชบอร์ด
            </Link>
          ) : (
            <Link
              href="/?auth=login"
              className="rounded-md border border-border px-3 py-1.5 text-sm transition-colors hover:bg-surface-hover motion-reduce:transition-none"
            >
              เข้าสู่ระบบ
            </Link>
          )}
        </div>
      </header>

      {/* Hero */}
      <main className="flex flex-1 flex-col">
        <section className="mx-auto flex w-full max-w-3xl flex-col items-center gap-6 px-6 pt-16 pb-12 text-center sm:pt-24">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent">
            ✦ วางแผนงานสไตล์ Jira ในภาษาไทย
          </span>
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            หยุดจดงานกระจัดกระจาย
            <br className="hidden sm:block" />{" "}
            <span className="text-accent">วางแผนเองทั้งทีม</span> ในที่เดียว
          </h1>
          <p className="max-w-xl text-base text-muted sm:text-lg">
            แพลนเอง (Peng) รวมบอร์ด, backlog และรายงานความคืบหน้าไว้ในแอปเดียว —
            รู้ทันทีว่าใครทำอะไร ค้างตรงไหน และงานจะเสร็จเมื่อไหร่
            เริ่มใช้ได้เลยไม่ต้องตั้งค่าให้ยุ่งยาก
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
                  href="/?auth=login"
                  className="rounded-md bg-accent px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover motion-reduce:transition-none"
                >
                  เริ่มใช้งาน — เข้าสู่ระบบ
                </Link>
                <Link
                  href="/?auth=register"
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

      <AuthModal open={showLogin} label="เข้าสู่ระบบ">
        <LoginForm googleEnabled={googleEnabled} next={next} />
      </AuthModal>
      <AuthModal open={showRegister} label="สมัครสมาชิก">
        <RegisterForm next={next} />
      </AuthModal>
    </div>
  );
}

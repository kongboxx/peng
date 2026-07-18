import Link from "next/link";

import { auth } from "@/server/auth/auth";
import {
  BoardIcon,
  BacklogIcon,
  ReportIcon,
  RoadmapIcon,
  SearchIcon,
  DashboardIcon,
} from "@/components/shell/icons";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { AuthModal } from "@/components/auth/AuthModal";
import { LoginForm } from "@/components/auth/LoginForm";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { LandingEffects } from "@/components/landing/LandingEffects";
import { GrassBand } from "@/components/landing/scenery";
import { PengLogo } from "@/components/brand/Brand";

export const metadata = {
  title: "แพลนเอง (Peng) — วางแผนงานของทีม",
  description:
    "เครื่องมือวางแผนและติดตามงานสำหรับทีมเล็ก: บอร์ด backlog roadmap และรายงาน ใช้ภาษาไทยทั้งระบบ",
};

/** ความสามารถแต่ละข้อมีสีของตัวเอง — สีเดียวกับที่ใช้ในเมนูข้างของแอปจริง */
const features = [
  {
    icon: BoardIcon,
    title: "บอร์ดแบบลากวาง",
    desc: "ลากการ์ดข้ามคอลัมน์ เห็นสถานะทุกงานของทีมในพริบตา",
    tone: "var(--accent)",
  },
  {
    icon: BacklogIcon,
    title: "Backlog และ Sprint",
    desc: "จัดลำดับความสำคัญ วาง story point แล้วปิดรอบงานได้ตามจริง",
    tone: "var(--coin-ink)",
  },
  {
    icon: RoadmapIcon,
    title: "Roadmap",
    desc: "กางไทม์ไลน์ทั้งโปรเจกต์ เห็นว่างานไหนทับกันตั้งแต่ยังไม่เริ่ม",
    tone: "var(--brick)",
  },
  {
    icon: ReportIcon,
    title: "รายงานสรุป",
    desc: "Burndown ความคืบหน้า และภาระของแต่ละคน สรุปให้ในหน้าเดียว",
    tone: "var(--fire)",
  },
  {
    icon: SearchIcon,
    title: "ค้นหาข้ามโปรเจกต์",
    desc: "พิมพ์คำเดียวเจอทุกงาน กรองด้วยผู้รับผิดชอบ สถานะ หรือป้ายกำกับ",
    tone: "var(--pipe)",
  },
  {
    icon: DashboardIcon,
    title: "แดชบอร์ดส่วนตัว",
    desc: "เปิดมาเห็นเลยว่าวันนี้ต้องทำอะไร และอะไรกำลังจะเลยกำหนด",
    tone: "var(--accent)",
  },
];

const steps = [
  {
    title: "วางแผน",
    desc: "ตั้งโปรเจกต์ ใส่งานลง backlog แล้วจัดลำดับว่าอะไรควรทำก่อน",
    tone: "var(--coin-ink)",
  },
  {
    title: "ลงมือ",
    desc: "เปิดรอบงาน ลากการ์ดบนบอร์ด ทีมเห็นตรงกันว่าใครถืองานไหนอยู่",
    tone: "var(--accent)",
  },
  {
    title: "วัดผล",
    desc: "ปิดรอบงาน อ่านรายงาน แล้วเอาสิ่งที่เรียนรู้ไปใช้กับรอบถัดไป",
    tone: "var(--pipe)",
  },
];

/** ระยะห่างมาตรฐานของทุก section — ใช้ค่าเดียวกันหมดเพื่อให้จังหวะหน้าสม่ำเสมอ */
const SECTION = "px-6 py-20 sm:px-8 sm:py-28";
const CONTAINER = "mx-auto w-full max-w-6xl";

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

  const primaryCta = isLoggedIn ? "/dashboard" : "/?auth=register";

  return (
    <div className="flex min-h-full flex-col overflow-x-clip">
      <LandingEffects />

      {/* ---------- แถบบนสุด ---------- */}
      <header className="sticky top-0 z-30 border-b-[3px] border-border-strong bg-background/90 backdrop-blur">
        <div
          className={`${CONTAINER} flex h-16 items-center justify-between px-6 sm:px-8`}
        >
          <Link href="/">
            <PengLogo name="แพลนเอง" textClassName="text-lg" />
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {[
              ["#about", "แนะนำ"],
              ["#features", "ความสามารถ"],
              ["#flow", "วิธีใช้"],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="rounded-lg px-3.5 py-2 text-sm font-medium text-muted transition-colors hover:bg-surface-hover hover:text-foreground"
              >
                {label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href={isLoggedIn ? "/dashboard" : "/?auth=login"}
              className="btn-block border-[3px] border-border-strong bg-accent px-4 py-2 text-sm font-bold text-white hover:bg-accent-hover"
            >
              {isLoggedIn ? "แดชบอร์ด" : "เข้าสู่ระบบ"}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex flex-1 flex-col">
        {/* ---------- ฮีโร่ ---------- */}
        <section className="sky-gradient scanlines relative overflow-hidden">
          <div
            className={`${CONTAINER} grid items-center gap-14 px-6 pt-20 pb-28 sm:px-8 sm:pt-28 sm:pb-36 lg:grid-cols-[1fr_1fr]`}
          >
            {/* ครึ่งบนของหน้าใช้ rise-in ไม่ใช่ reveal — reveal เริ่มที่ opacity 0
                แล้วรอ IntersectionObserver ทำให้หน้าแรกว่างเปล่าจนกว่า JS จะโหลดเสร็จ */}
            <div className="rise-in flex flex-col items-start gap-6">
              {/* ข้อความไทยล้วน — ใช้ pixel-label ไม่ได้ ความเป็น 8-bit มาจากกรอบหนากับมุมฉากแทน */}
              <span className="block-edge border-[3px] border-border-strong bg-coin px-3 py-1.5 text-xs font-bold text-[#21181b]">
                วางแผนงานของทีม เป็นภาษาไทยทั้งระบบ
              </span>
              <h1 className="text-4xl font-semibold sm:text-5xl">
                งานทั้งทีมอยู่ที่เดียว
                <br />
                <span className="bg-accent px-2 text-white">
                  รู้ทันทีว่าค้างตรงไหน
                </span>
              </h1>
              {/* แถบสี 5 ช่อง — ตัวคั่นประจำหน้าแรก บอกว่านี่ไม่ใช่หน้าเอกสาร */}
              <span
                aria-hidden
                className="pixel-rainbow h-2 w-56 border-2 border-border-strong"
              />
              <p className="max-w-lg text-base leading-relaxed text-foreground/80 sm:text-lg">
                แพลนเองรวมบอร์ด backlog roadmap
                และรายงานความคืบหน้าไว้ในแอปเดียว ตั้งค่าเสร็จภายในไม่กี่นาที
                แล้วเริ่มใช้กับทีมได้เลย
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Link
                  href={primaryCta}
                  className="btn-coin btn-block border-[3px] border-border-strong px-6 py-3 text-sm font-bold"
                >
                  {isLoggedIn ? "เข้าสู่แดชบอร์ด" : "เริ่มใช้ฟรี"}
                </Link>
                <a
                  href="#features"
                  className="btn-block border-[3px] border-border-strong bg-surface px-6 py-3 text-center text-sm font-bold transition-colors hover:bg-surface-hover"
                >
                  ดูความสามารถ
                </a>
              </div>
            </div>

            {/* ตัวอย่างบอร์ด — บอกว่าแอปหน้าตายังไงดีกว่าใส่ภาพประกอบ */}
            <div className="rise-in hidden lg:block">
              <div className="block-edge overflow-hidden border-[3px] border-border-strong bg-surface">
                <div className="flex items-center gap-2 border-b-[3px] border-border-strong bg-surface-hover px-4 py-3">
                  <span className="h-2.5 w-2.5 bg-fire" />
                  <span className="h-2.5 w-2.5 bg-coin" />
                  <span className="h-2.5 w-2.5 bg-pipe" />
                  <span className="ml-2 font-pixel text-xs text-muted">
                    PENG / บอร์ด
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3 p-4">
                  {[
                    { name: "ต้องทำ", n: 3, tone: "var(--muted)" },
                    { name: "กำลังทำ", n: 2, tone: "var(--accent)" },
                    { name: "เสร็จ", n: 3, tone: "var(--pipe)" },
                  ].map((col) => (
                    <div key={col.name} className="flex flex-col gap-2">
                      <p
                        className="pixel-label border-2 px-1.5 py-1 text-center"
                        style={{
                          color: col.tone,
                          borderColor: col.tone,
                          background: `color-mix(in srgb, ${col.tone} 14%, transparent)`,
                        }}
                      >
                        {col.name}
                      </p>
                      {Array.from({ length: col.n }).map((_, i) => (
                        <div
                          key={i}
                          className="flex flex-col gap-2 border-2 border-border bg-background p-2.5"
                          style={{ borderLeft: `5px solid ${col.tone}` }}
                        >
                          <span className="block h-1.5 w-4/5 bg-foreground/25" />
                          <span className="block h-1.5 w-3/5 bg-foreground/12" />
                          <span
                            className="block h-2 w-6"
                            style={{ background: col.tone }}
                          />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* แถบหญ้าปิดท้ายฮีโร่ */}
          <GrassBand className="absolute right-0 bottom-0 left-0 h-10 sm:h-14" />
        </section>

        {/* ---------- แนะนำ ---------- */}
        <section id="about" className={`${SECTION} scroll-mt-16`}>
          <div className={`${CONTAINER} reveal max-w-3xl text-center`}>
            <h2 className="text-3xl font-semibold sm:text-4xl">
              แพลนเองคืออะไร
            </h2>
            <p className="mt-5 text-base leading-relaxed text-muted sm:text-lg">
              เครื่องมือวางแผนงานสำหรับทีมเล็กที่ไม่อยากเสียเวลาตั้งค่า
              มีเท่าที่ใช้จริงทุกวัน — บอร์ด backlog รอบงาน และรายงาน
              ทุกเมนูเป็นภาษาไทย ไม่ต้องแปลศัพท์ให้ทีมฟังก่อนเริ่มใช้
            </p>
          </div>
        </section>

        {/* ---------- ความสามารถ ---------- */}
        <section
          id="features"
          className={`${SECTION} scroll-mt-16 border-y border-border bg-surface`}
        >
          <div className={CONTAINER}>
            <div className="reveal mb-14 max-w-2xl">
              <h2 className="text-3xl font-semibold sm:text-4xl">ความสามารถ</h2>
              <p className="mt-4 text-base leading-relaxed text-muted">
                ของทุกอย่างที่ทีมต้องใช้ อยู่ในที่เดียว
                ไม่ต้องสลับหลายเครื่องมือ
              </p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ icon: Icon, title, desc, tone }) => (
                <div
                  key={title}
                  className="reveal block-edge flex flex-col gap-3 border-[3px] border-border-strong bg-background p-6"
                >
                  {/* หัวการ์ดเป็นแถบสีทึบ — ระบุหมวดได้จากสีก่อนอ่านตัวหนังสือ */}
                  <span
                    className="flex h-11 w-11 items-center justify-center border-[3px] border-border-strong text-white"
                    style={{ background: tone }}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="text-base font-bold">{title}</h3>
                  <p className="text-sm leading-relaxed text-muted">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- วิธีใช้ ---------- */}
        <section id="flow" className={`${SECTION} scroll-mt-16`}>
          <div className={CONTAINER}>
            <div className="reveal mb-14 max-w-2xl">
              <h2 className="text-3xl font-semibold sm:text-4xl">
                ใช้งานยังไง
              </h2>
              <p className="mt-4 text-base leading-relaxed text-muted">
                สามขั้น วนซ้ำได้ทุกรอบงาน
              </p>
            </div>
            <ol className="grid gap-6 md:grid-cols-3">
              {steps.map((s, i) => (
                <li
                  key={s.title}
                  className="reveal block-edge flex flex-col gap-3 border-[3px] border-border-strong bg-surface p-6"
                  style={{ transitionDelay: `${i * 80}ms` }}
                >
                  {/* เลขขั้นเป็นบล็อกสีทึบ — ลำดับต้องอ่านออกก่อนหัวข้อ */}
                  <span
                    className="font-pixel flex h-10 w-10 items-center justify-center border-[3px] border-border-strong text-lg text-white"
                    style={{ background: s.tone }}
                  >
                    {i + 1}
                  </span>
                  <h3 className="text-xl font-bold">{s.title}</h3>
                  <p className="text-sm leading-relaxed text-muted">{s.desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------- ชวนเริ่มใช้ ---------- */}
        <section className={SECTION}>
          <div
            className={`${CONTAINER} block-edge reveal max-w-3xl border-[3px] border-border-strong bg-surface px-8 py-14 text-center`}
          >
            <span
              aria-hidden
              className="pixel-rainbow mx-auto mb-6 block h-2 w-40 border-2 border-border-strong"
            />
            <h2 className="text-3xl font-bold sm:text-4xl">
              เริ่มกับทีมของคุณวันนี้
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-muted">
              สมัครฟรี ไม่ต้องใช้บัตร สร้างโปรเจกต์แรกแล้วชวนทีมเข้ามาได้ทันที
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href={primaryCta}
                className="btn-coin btn-block border-[3px] border-border-strong px-7 py-3 text-sm font-bold"
              >
                {isLoggedIn ? "เข้าสู่แดชบอร์ด" : "สมัครใช้งานฟรี"}
              </Link>
              {!isLoggedIn && (
                <Link
                  href="/?auth=login"
                  className="btn-block border-[3px] border-border-strong bg-background px-7 py-3 text-sm font-bold transition-colors hover:bg-surface-hover"
                >
                  มีบัญชีแล้ว
                </Link>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* ---------- ท้ายหน้า ---------- */}
      <footer className="border-t border-border">
        <div
          className={`${CONTAINER} grid gap-10 px-6 py-14 sm:grid-cols-3 sm:px-8`}
        >
          <div>
            <PengLogo name="แพลนเอง" textClassName="text-base" />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">
              เครื่องมือวางแผนและติดตามงานสำหรับทีมเล็ก ใช้ภาษาไทยทั้งระบบ
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold">ทางลัด</p>
            <ul className="mt-4 flex flex-col gap-2.5 text-sm text-muted">
              {[
                ["#about", "แนะนำ"],
                ["#features", "ความสามารถ"],
                ["#flow", "วิธีใช้"],
              ].map(([href, label]) => (
                <li key={href}>
                  <a
                    href={href}
                    className="transition-colors hover:text-accent"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold">บัญชี</p>
            <ul className="mt-4 flex flex-col gap-2.5 text-sm text-muted">
              <li>
                <Link
                  href={isLoggedIn ? "/dashboard" : "/?auth=login"}
                  className="transition-colors hover:text-accent"
                >
                  {isLoggedIn ? "แดชบอร์ด" : "เข้าสู่ระบบ"}
                </Link>
              </li>
              {!isLoggedIn && (
                <li>
                  <Link
                    href="/?auth=register"
                    className="transition-colors hover:text-accent"
                  >
                    สมัครใช้งาน
                  </Link>
                </li>
              )}
            </ul>
          </div>
        </div>
        <div className="border-t border-border px-6 py-6 text-center text-xs text-muted sm:px-8">
          แพลนเอง (Peng) · เครื่องมือวางแผนงานสำหรับทีม
        </div>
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

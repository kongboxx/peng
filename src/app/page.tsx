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
import { PengLogo, PengMascot } from "@/components/brand/Brand";
import {
  Bush,
  BrickBlock,
  Cloud,
  Coin,
  Pipe,
  QBlock,
  Star,
} from "@/components/landing/scenery";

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
    icon: RoadmapIcon,
    title: "Roadmap",
    desc: "กางไทม์ไลน์ทั้งโปรเจกต์ เห็นว่างานไหนทับกันตั้งแต่ยังไม่เริ่ม",
  },
  {
    icon: ReportIcon,
    title: "รายงานสรุป",
    desc: "Burndown ความคืบหน้า และภาระของทีม สรุปให้ในหน้าเดียว",
  },
  {
    icon: SearchIcon,
    title: "ค้นหาข้ามโปรเจกต์",
    desc: "พิมพ์คำเดียวเจอทุกงาน กรองด้วยผู้รับผิดชอบ สถานะ หรือป้ายกำกับ",
  },
  {
    icon: DashboardIcon,
    title: "แดชบอร์ดส่วนตัว",
    desc: "เปิดมาเห็นเลยว่าวันนี้ต้องทำอะไร และอะไรกำลังจะเลยกำหนด",
  },
];

const tools = [
  {
    tag: "ด่าน 1",
    tone: "pipe",
    title: "วางแผน",
    desc: "ตั้งโปรเจกต์ ใส่งานลง backlog แล้วจัดลำดับว่าอะไรควรทำก่อน",
  },
  {
    tag: "ด่าน 2",
    tone: "accent",
    title: "ลงมือ",
    desc: "เปิด sprint ลากการ์ดบนบอร์ด ทีมเห็นตรงกันว่าใครถืองานไหนอยู่",
  },
  {
    tag: "ด่าน 3",
    tone: "coin",
    title: "วัดผล",
    desc: "ปิด sprint อ่านรายงาน แล้วเอาสิ่งที่เรียนรู้ไปใช้กับรอบถัดไป",
  },
] as const;

const toneClass = {
  pipe: "bg-pipe-soft text-pipe ring-pipe/30",
  accent: "bg-accent-soft text-accent ring-accent/30",
  coin: "bg-coin-soft text-[color-mix(in_srgb,var(--coin)_65%,#000)] ring-coin/40",
} as const;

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
    <div className="flex min-h-full flex-col overflow-x-clip">
      <LandingEffects />

      {/* ---------- แถบบนสุด ---------- */}
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link href="/">
            <PengLogo
              name="แพลนเอง"
              markClassName="h-9 w-9"
              textClassName="text-lg"
            />
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {[
              ["#about", "แนะนำ"],
              ["#features", "ความสามารถ"],
              ["#flow", "วิธีใช้"],
              ["#start", "เริ่มใช้งาน"],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="rounded-full px-3.5 py-1.5 text-sm font-medium text-foreground/75 transition-colors hover:bg-surface-hover hover:text-foreground"
              >
                {label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href={isLoggedIn ? "/dashboard" : "/?auth=login"}
              className="btn-block rounded-full bg-fire px-5 py-2 text-sm font-semibold text-white hover:bg-[color-mix(in_srgb,var(--fire)_88%,#000)]"
            >
              {isLoggedIn ? "แดชบอร์ด" : "เข้าสู่ระบบ"}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex flex-1 flex-col">
        {/* ---------- ฮีโร่ ---------- */}
        <section className="sky-gradient relative overflow-hidden pt-16 pb-32 sm:pt-24 sm:pb-40">
          {/* เมฆลอย — ก้อนใหญ่อยู่ใกล้เลยลอยเร็วกว่า ก้อนเล็กอยู่ไกลลอยช้า เกิดความลึก
              (กำหนดขนาดด้วย h/w ไม่ใช้ scale เพราะ transform จะถูก animation ทับ) */}
          <Cloud className="anim-drift absolute top-8 left-0 h-10 w-28 [animation-duration:26s]" />
          <Cloud className="anim-drift absolute top-28 left-0 h-7 w-[4.5rem] [animation-duration:38s] [animation-delay:-12s]" />
          <Cloud className="anim-drift absolute top-20 left-0 h-5 w-14 opacity-80 [animation-duration:52s] [animation-delay:-30s]" />
          <Cloud className="anim-drift absolute top-44 left-0 h-6 w-16 opacity-70 [animation-duration:46s] [animation-delay:-5s]" />

          {/* บล็อกลอย — ขยับตาม scroll */}
          <div
            data-parallax="-0.12"
            className="pointer-events-none absolute top-24 right-[8%] hidden gap-2 lg:flex"
          >
            <BrickBlock />
            <QBlock className="pointer-events-auto" />
            <BrickBlock />
          </div>
          <Star className="absolute top-40 right-[28%] hidden h-9 w-9 lg:block" />
          <Coin className="absolute top-[8.5rem] right-[20%] hidden lg:inline-flex" />

          <div className="relative mx-auto grid w-full max-w-6xl items-center gap-10 px-5 sm:px-8 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="reveal flex flex-col items-start gap-6">
              <span className="inline-flex items-center gap-2 rounded-full bg-background/80 px-4 py-1.5 text-xs font-semibold text-accent ring-1 ring-accent/25">
                <Coin spin={false} className="h-4 w-4" />
                วางแผนงานสไตล์ Jira ในภาษาไทย
              </span>
              <h1 className="font-display text-4xl font-bold sm:text-5xl lg:text-6xl">
                เปลี่ยนกองงานยุ่ง
                <br />
                ให้เป็น <span className="text-fire">ด่านที่ผ่านได้</span>
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-foreground/80 sm:text-lg">
                แพลนเอง (Peng) รวมบอร์ด, backlog, roadmap
                และรายงานความคืบหน้าไว้ในแอปเดียว — รู้ทันทีว่าใครทำอะไร
                ค้างตรงไหน และงานจะเสร็จเมื่อไหร่
                เริ่มใช้ได้เลยไม่ต้องตั้งค่าให้ยุ่งยาก
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                {isLoggedIn ? (
                  <Link
                    href="/dashboard"
                    className="btn-block rounded-full bg-accent px-7 py-3 text-sm font-semibold text-white hover:bg-accent-hover"
                  >
                    เข้าสู่แดชบอร์ด
                  </Link>
                ) : (
                  <>
                    <Link
                      href="/?auth=register"
                      className="btn-block rounded-full bg-pipe px-7 py-3 text-sm font-semibold text-white hover:bg-[color-mix(in_srgb,var(--pipe)_88%,#000)]"
                    >
                      เริ่มใช้ฟรี
                    </Link>
                    <Link
                      href="/?auth=login"
                      className="btn-block rounded-full bg-accent px-7 py-3 text-sm font-semibold text-white hover:bg-accent-hover"
                    >
                      เข้าสู่ระบบ
                    </Link>
                  </>
                )}
              </div>
            </div>

            {/* ภาพจำลองบอร์ด — แทนตัวละคร ใช้ของจริงที่แอปทำได้ */}
            <div className="reveal hidden lg:block">
              <div className="block-edge tilt-card rounded-2xl border-2 border-border bg-surface p-4">
                <div className="mb-3 flex items-center gap-1.5">
                  {["bg-fire", "bg-coin", "bg-pipe"].map((c) => (
                    <span key={c} className={`h-2.5 w-2.5 rounded-full ${c}`} />
                  ))}
                  <span className="ml-2 font-mono text-[11px] text-muted">
                    PENG / board
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { name: "ต้องทำ", tone: "bg-surface-hover", n: 3 },
                    { name: "กำลังทำ", tone: "bg-accent-soft", n: 2 },
                    { name: "เสร็จ", tone: "bg-pipe-soft", n: 4 },
                  ].map((col) => (
                    <div
                      key={col.name}
                      className={`flex flex-col gap-2 rounded-xl p-2 ${col.tone}`}
                    >
                      <p className="px-1 text-[11px] font-semibold text-muted">
                        {col.name}
                      </p>
                      {Array.from({ length: col.n }).map((_, i) => (
                        <div
                          key={i}
                          className="rounded-2xl border-2 border-border bg-background p-2"
                        >
                          <span className="block h-1.5 w-4/5 rounded-full bg-foreground/25" />
                          <span className="mt-1.5 block h-1.5 w-3/5 rounded-full bg-foreground/15" />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* พื้นด่าน — ท่อ พุ่มไม้ แล้วปิดด้วยแถบหญ้า */}
          <div className="pointer-events-none absolute right-0 bottom-6 left-0 flex items-end justify-between px-[6%]">
            <Bush className="hidden sm:block" />
            {/* มาสคอตยืนบนพื้นด่าน — เพนกวิน มาจากเสียง "เพน" ในชื่อแพลนเอง */}
            <PengMascot className="hidden h-28 w-auto sm:block" float />
            <Pipe className="hidden md:flex" />
            <Bush className="hidden scale-75 sm:block" />
          </div>
          <div className="ground-strip absolute right-0 bottom-0 left-0 h-8" />
        </section>

        {/* ---------- แนะนำ ---------- */}
        <section id="about" className="scroll-mt-20 px-5 py-20 sm:px-8">
          <div className="reveal mx-auto max-w-3xl rounded-[2.5rem] border-2 border-border bg-surface px-8 py-12 text-center block-edge">
            <span className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-accent-soft">
              <BoardIcon className="h-5 w-5 text-accent" />
            </span>
            <h2 className="font-display text-3xl font-bold sm:text-4xl">
              แพลนเองคืออะไร
            </h2>
            <p className="mx-auto mt-4 max-w-2xl leading-relaxed text-muted">
              เครื่องมือวางแผนงานที่ตัดส่วนเกินของ Jira ออก
              เหลือไว้แต่สิ่งที่ทีมเล็กใช้จริงทุกวัน — บอร์ด, backlog, sprint
              และรายงาน ใช้ภาษาไทยทั้งระบบ ตั้งค่าเสร็จภายในไม่กี่นาที
              แล้วเริ่มลากการ์ดได้เลย
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href={isLoggedIn ? "/dashboard" : "/?auth=register"}
                className="btn-block rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover"
              >
                {isLoggedIn ? "ไปที่แดชบอร์ด" : "ลองเลย"}
              </Link>
              <a
                href="#features"
                className="rounded-full border-2 border-border px-6 py-2.5 text-sm font-semibold transition-colors hover:bg-surface-hover"
              >
                ดูความสามารถ
              </a>
            </div>
          </div>
        </section>

        {/* ---------- ความสามารถ ---------- */}
        <section
          id="features"
          className="scroll-mt-20 bg-accent-soft/45 px-5 py-20 sm:px-8"
        >
          <div className="mx-auto max-w-6xl">
            <div className="reveal mb-12 text-center">
              <h2 className="font-display text-3xl font-bold sm:text-4xl">
                ความสามารถ
              </h2>
              <p className="mt-3 text-muted">
                ของทุกอย่างที่ทีมต้องใช้ อยู่ในที่เดียว
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ icon: Icon, title, desc }) => (
                <div
                  key={title}
                  className="reveal block-edge flex flex-col gap-3 rounded-2xl border-2 border-border bg-surface p-6 transition-transform hover:-translate-y-1 motion-reduce:hover:translate-y-0"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-coin-soft text-[color-mix(in_srgb,var(--coin)_60%,#000)]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="font-display text-lg font-semibold">
                    {title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- วิธีใช้ (3 ด่าน) ---------- */}
        <section id="flow" className="scroll-mt-20 px-5 py-20 sm:px-8">
          <div className="mx-auto max-w-6xl">
            <div className="reveal mb-12 text-center">
              <h2 className="font-display text-3xl font-bold sm:text-4xl">
                ใช้งานยังไง
              </h2>
              <p className="mt-3 text-muted">สามด่าน วนซ้ำได้ทุก sprint</p>
            </div>
            <div className="grid gap-5 md:grid-cols-3">
              {tools.map((t, i) => (
                <div
                  key={t.title}
                  className="reveal block-edge tilt-card relative rounded-2xl border-2 border-border bg-surface p-7"
                  style={{ transitionDelay: `${i * 70}ms` }}
                >
                  <span
                    className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ring-1 ${toneClass[t.tone]}`}
                  >
                    {t.tag}
                  </span>
                  <h3 className="mt-4 font-display text-2xl font-bold">
                    {t.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    {t.desc}
                  </p>
                  <span className="pointer-events-none absolute -top-3 -right-3 font-display text-5xl font-bold text-foreground/[0.07]">
                    {i + 1}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- ชวนเริ่มใช้ ---------- */}
        <section
          id="start"
          className="brick-pattern scroll-mt-20 px-5 py-20 sm:px-8"
        >
          <div className="reveal mx-auto max-w-3xl rounded-[2.5rem] border-2 border-border bg-background px-8 py-12 text-center block-edge">
            <div className="mb-5 flex items-center justify-center gap-3">
              <Coin />
              <Star className="h-7 w-7" />
              <Coin className="[animation-delay:-1s]" />
            </div>
            <h2 className="font-display text-3xl font-bold sm:text-4xl">
              พร้อมเริ่มด่านแรกหรือยัง
            </h2>
            <p className="mx-auto mt-3 max-w-xl leading-relaxed text-muted">
              สมัครฟรี ไม่ต้องใช้บัตร สร้างโปรเจกต์แรกแล้วชวนทีมเข้ามาได้ทันที
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href={isLoggedIn ? "/dashboard" : "/?auth=register"}
                className="btn-block rounded-full bg-pipe px-7 py-3 text-sm font-semibold text-white hover:bg-[color-mix(in_srgb,var(--pipe)_88%,#000)]"
              >
                {isLoggedIn ? "เข้าสู่แดชบอร์ด" : "สมัครใช้งานฟรี"}
              </Link>
              {!isLoggedIn && (
                <Link
                  href="/?auth=login"
                  className="rounded-full border-2 border-border bg-surface px-7 py-3 text-sm font-semibold transition-colors hover:bg-surface-hover"
                >
                  มีบัญชีแล้ว
                </Link>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* ---------- ท้ายหน้า ---------- */}
      <footer className="relative bg-surface pt-14">
        <div className="ground-strip absolute top-0 right-0 left-0 h-5" />
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 pb-10 sm:grid-cols-3 sm:px-8">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="block-edge flex h-9 w-9 items-center justify-center rounded-lg bg-fire font-display text-base font-bold text-white ring-2 ring-[color-mix(in_srgb,var(--fire)_55%,#000)]">
                พ
              </span>
              <span className="font-display text-lg font-bold">แพลนเอง</span>
            </div>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">
              เครื่องมือวางแผนและติดตามงานสำหรับทีมเล็ก ใช้ภาษาไทยทั้งระบบ
            </p>
          </div>
          <div>
            <p className="font-display text-sm font-semibold">ทางลัด</p>
            <ul className="mt-3 flex flex-col gap-2 text-sm text-muted">
              {[
                ["#about", "แนะนำ"],
                ["#features", "ความสามารถ"],
                ["#flow", "วิธีใช้"],
                ["#start", "เริ่มใช้งาน"],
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
            <p className="font-display text-sm font-semibold">บัญชี</p>
            <ul className="mt-3 flex flex-col gap-2 text-sm text-muted">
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
        <div className="border-t border-border px-5 py-5 text-center text-xs text-muted sm:px-8">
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

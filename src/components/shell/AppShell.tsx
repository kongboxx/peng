"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { logoutAction } from "@/app/(auth)/actions";
import { PengLogo } from "@/components/brand/Brand";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { GlobalSearch } from "@/components/search/GlobalSearch";
import { GlobalCreate } from "@/components/shell/GlobalCreate";
import { LocaleSwitcher } from "@/components/i18n/LocaleSwitcher";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { Avatar } from "@/components/ui/Avatar";
import { projectBadgeStyle } from "@/lib/project-tone";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/th";
import {
  DashboardIcon,
  FolderIcon,
  SearchIcon,
  RoadmapIcon,
  BoardIcon,
  BacklogIcon,
  ReportIcon,
  SettingsIcon,
  PlusIcon,
} from "./icons";

interface ProjectLink {
  key: string;
  name: string;
}

interface Props {
  projects: ProjectLink[];
  userId: string;
  userName: string;
  userEmail: string;
  userImage: string | null;
  locale: Locale;
  dict: Dictionary;
  children: ReactNode;
}

/** เมนูผู้ใช้มุมขวาบน — avatar + dropdown (โปรไฟล์ / ออกจากระบบ) */
function UserMenu({
  userId,
  userName,
  userEmail,
  userImage,
  dict,
}: {
  userId: string;
  userName: string;
  userEmail: string;
  userImage: string | null;
  dict: Dictionary;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const display = userName || userEmail;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={dict.nav.profile}
        className="flex items-center gap-2 rounded-full p-0.5 transition-colors hover:bg-surface-hover"
      >
        <Avatar id={userId} name={display} image={userImage} size="md" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-2xl border border-border bg-background py-1 shadow-lg"
        >
          <div className="flex items-center gap-2.5 border-b border-border px-3 py-2.5">
            <Avatar id={userId} name={display} image={userImage} size="md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{display}</p>
              <p className="truncate text-xs text-muted">{userEmail}</p>
            </div>
          </div>
          <Link
            href="/profile"
            onClick={() => setOpen(false)}
            role="menuitem"
            className="block px-3 py-2 text-sm transition-colors hover:bg-surface-hover"
          >
            {dict.nav.profile}
          </Link>
          <form action={logoutAction}>
            <button
              type="submit"
              role="menuitem"
              className="w-full px-3 py-2 text-left text-sm text-red-600 transition-colors hover:bg-surface-hover"
            >
              {dict.nav.logout}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

/**
 * หนึ่งบรรทัดในเมนูข้าง
 * ไอคอนมีสีประจำเมนูเสมอ (ไม่ใช่เทาเหมือนกันหมด) เพื่อให้กวาดตาหาเมนูได้จากสี
 * ส่วนเมนูที่เปิดอยู่ = พื้นอ่อนสีเดียวกัน + แถบทึบซ้ายมือ
 */
function NavItem({
  href,
  active,
  icon,
  label,
  tone,
}: {
  href: string;
  active: boolean;
  icon: ReactNode;
  label: string;
  /** ค่า CSS สีประจำเมนู เช่น "var(--accent)" */
  tone: string;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      style={
        active
          ? {
              borderLeftColor: tone,
              background: `color-mix(in srgb, ${tone} 16%, transparent)`,
            }
          : { borderLeftColor: "transparent" }
      }
      className={`flex h-9 items-center gap-2.5 border-l-[3px] px-3 text-sm transition-colors ${
        active ? "font-semibold" : "text-foreground/80 hover:bg-surface-hover"
      }`}
    >
      <span style={{ color: tone }}>{icon}</span>
      <span className="truncate">{label}</span>
    </Link>
  );
}

/** ตัวย่อ key เป็น badge สี่เหลี่ยม (เหมือน avatar โปรเจกต์ของ Jira) */
function ProjectBadge({ pkey }: { pkey: string }) {
  return (
    <span
      className="pixel-label flex h-6 w-6 shrink-0 items-center justify-center border"
      style={projectBadgeStyle(pkey)}
    >
      {pkey.slice(0, 2)}
    </span>
  );
}

export function AppShell({
  projects,
  userId,
  userName,
  userEmail,
  userImage,
  locale,
  dict,
  children,
}: Props) {
  const pathname = usePathname();

  // หา project ปัจจุบันจาก path (ยกเว้น /projects/new)
  const match = pathname.match(/^\/projects\/([^/]+)/);
  const currentKey = match && match[1] !== "new" ? match[1] : null;
  const currentProject =
    projects.find((p) => p.key === currentKey) ??
    (currentKey ? { key: currentKey, name: currentKey } : null);

  const isProjectSub = (suffix: string) =>
    currentKey ? pathname === `/projects/${currentKey}${suffix}` : false;

  return (
    <div className="flex h-dvh">
      {/* Sidebar */}
      <aside className="flex w-60 shrink-0 flex-col border-r-[3px] border-border-strong bg-surface">
        <Link
          href="/dashboard"
          className="flex h-14 items-center gap-2.5 border-b border-border px-4"
        >
          <PengLogo name={dict.app.name} />
        </Link>

        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
          <NavItem
            href="/dashboard"
            active={pathname === "/dashboard"}
            icon={<DashboardIcon />}
            label={dict.nav.dashboard}
            tone="var(--accent)"
          />
          <NavItem
            href="/projects"
            active={pathname === "/projects"}
            icon={<FolderIcon />}
            label={dict.nav.allProjects}
            tone="var(--brick)"
          />
          <NavItem
            href="/search"
            active={pathname === "/search"}
            icon={<SearchIcon />}
            label={dict.nav.search}
            tone="var(--pipe)"
          />

          {currentProject && (
            <div className="mt-5">
              <div className="flex h-9 items-center gap-2 px-3">
                <ProjectBadge pkey={currentProject.key} />
                <span className="truncate text-sm font-semibold">
                  {currentProject.name}
                </span>
              </div>
              <div className="mt-1 flex flex-col gap-1">
                <NavItem
                  href={`/projects/${currentProject.key}/roadmap`}
                  active={pathname.startsWith(
                    `/projects/${currentProject.key}/roadmap`,
                  )}
                  icon={<RoadmapIcon />}
                  label={dict.nav.roadmap}
                  tone="var(--brick)"
                />
                <NavItem
                  href={`/projects/${currentProject.key}/board`}
                  active={pathname.startsWith(
                    `/projects/${currentProject.key}/board`,
                  )}
                  icon={<BoardIcon />}
                  label={dict.nav.board}
                  tone="var(--accent)"
                />
                <NavItem
                  href={`/projects/${currentProject.key}/backlog`}
                  active={pathname.startsWith(
                    `/projects/${currentProject.key}/backlog`,
                  )}
                  icon={<BacklogIcon />}
                  label={dict.nav.backlog}
                  tone="var(--coin-ink)"
                />
                <NavItem
                  href={`/projects/${currentProject.key}/reports`}
                  active={pathname.startsWith(
                    `/projects/${currentProject.key}/reports`,
                  )}
                  icon={<ReportIcon />}
                  label={dict.nav.reports}
                  tone="var(--fire)"
                />
                <NavItem
                  href={`/projects/${currentProject.key}/settings`}
                  active={isProjectSub("/settings")}
                  icon={<SettingsIcon />}
                  label={dict.nav.settings}
                  tone="var(--muted)"
                />
              </div>
            </div>
          )}

          {projects.length > 0 && (
            <div className="mt-5">
              <p className="pixel-label px-3 pt-2 pb-2 text-muted">
                {dict.nav.myProjects}
              </p>
              <div className="flex flex-col gap-1">
                {projects.map((p) => (
                  <Link
                    key={p.key}
                    href={`/projects/${p.key}`}
                    className={`flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors ${
                      p.key === currentKey
                        ? "font-medium text-foreground"
                        : "text-foreground/70 hover:bg-surface-hover"
                    }`}
                  >
                    <ProjectBadge pkey={p.key} />
                    <span className="truncate">{p.name}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </nav>

        <div className="border-t border-border p-3">
          <Link
            href="/projects/new"
            className="btn-block flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
          >
            <PlusIcon className="h-4 w-4" />
            {dict.nav.projects}
          </Link>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b-[3px] border-border-strong px-6">
          <div className="flex flex-1 justify-start">
            <GlobalSearch dict={dict.search} />
          </div>
          <GlobalCreate projects={projects} label={dict.nav.createIssue} />
          <ThemeToggle />
          <LocaleSwitcher current={locale} />
          <NotificationBell locale={locale} dict={dict.notifications} />
          <UserMenu
            userId={userId}
            userName={userName}
            userEmail={userEmail}
            userImage={userImage}
            dict={dict}
          />
        </header>
        <main className="flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}

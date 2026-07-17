"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { logoutAction } from "@/app/(auth)/actions";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { GlobalSearch } from "@/components/search/GlobalSearch";
import { LocaleSwitcher } from "@/components/i18n/LocaleSwitcher";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/th";
import {
  DashboardIcon,
  FolderIcon,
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
  userEmail: string;
  locale: Locale;
  dict: Dictionary;
  children: ReactNode;
}

function NavItem({
  href,
  active,
  icon,
  label,
}: {
  href: string;
  active: boolean;
  icon: ReactNode;
  label: string;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors ${
        active
          ? "bg-accent-soft font-medium text-accent"
          : "text-foreground/80 hover:bg-surface-hover"
      }`}
    >
      <span className={active ? "text-accent" : "text-muted"}>{icon}</span>
      <span className="truncate">{label}</span>
    </Link>
  );
}

/** ตัวย่อ key เป็น badge สี่เหลี่ยม (เหมือน avatar โปรเจกต์ของ Jira) */
function ProjectBadge({ pkey }: { pkey: string }) {
  return (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-accent/15 text-[10px] font-bold uppercase text-accent">
      {pkey.slice(0, 2)}
    </span>
  );
}

export function AppShell({
  projects,
  userEmail,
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
    <div className="flex h-full">
      {/* Sidebar */}
      <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-surface">
        <Link
          href="/dashboard"
          className="flex h-14 items-center gap-2 border-b border-border px-4"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded bg-accent text-sm font-bold text-white">
            พ
          </span>
          <span className="font-semibold">{dict.app.name}</span>
        </Link>

        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-3">
          <NavItem
            href="/dashboard"
            active={pathname === "/dashboard"}
            icon={<DashboardIcon />}
            label={dict.nav.dashboard}
          />
          <NavItem
            href="/projects"
            active={pathname === "/projects"}
            icon={<FolderIcon />}
            label={dict.nav.allProjects}
          />

          {currentProject && (
            <div className="mt-4">
              <div className="flex items-center gap-2 px-2.5 py-1.5">
                <ProjectBadge pkey={currentProject.key} />
                <span className="truncate text-sm font-semibold">
                  {currentProject.name}
                </span>
              </div>
              <div className="mt-0.5 flex flex-col gap-0.5">
                <NavItem
                  href={`/projects/${currentProject.key}`}
                  active={isProjectSub("")}
                  icon={<FolderIcon />}
                  label={dict.nav.overview}
                />
                <NavItem
                  href={`/projects/${currentProject.key}/roadmap`}
                  active={pathname.startsWith(
                    `/projects/${currentProject.key}/roadmap`,
                  )}
                  icon={<RoadmapIcon />}
                  label={dict.nav.roadmap}
                />
                <NavItem
                  href={`/projects/${currentProject.key}/board`}
                  active={pathname.startsWith(
                    `/projects/${currentProject.key}/board`,
                  )}
                  icon={<BoardIcon />}
                  label={dict.nav.board}
                />
                <NavItem
                  href={`/projects/${currentProject.key}/backlog`}
                  active={pathname.startsWith(
                    `/projects/${currentProject.key}/backlog`,
                  )}
                  icon={<BacklogIcon />}
                  label={dict.nav.backlog}
                />
                <NavItem
                  href={`/projects/${currentProject.key}/reports`}
                  active={pathname.startsWith(
                    `/projects/${currentProject.key}/reports`,
                  )}
                  icon={<ReportIcon />}
                  label={dict.nav.reports}
                />
                <NavItem
                  href={`/projects/${currentProject.key}/settings`}
                  active={isProjectSub("/settings")}
                  icon={<SettingsIcon />}
                  label={dict.nav.settings}
                />
              </div>
            </div>
          )}

          {projects.length > 0 && (
            <div className="mt-4">
              <p className="px-2.5 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">
                {dict.nav.myProjects}
              </p>
              <div className="flex flex-col gap-0.5">
                {projects.map((p) => (
                  <Link
                    key={p.key}
                    href={`/projects/${p.key}`}
                    className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors ${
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
            className="flex items-center justify-center gap-1.5 rounded-md bg-accent px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            <PlusIcon className="h-4 w-4" />
            {dict.nav.projects}
          </Link>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-6">
          <div className="flex flex-1 justify-start">
            <GlobalSearch dict={dict.search} />
          </div>
          <ThemeToggle />
          <LocaleSwitcher current={locale} />
          <NotificationBell locale={locale} dict={dict.notifications} />
          <span className="hidden text-sm text-muted sm:inline">
            {userEmail}
          </span>
          <form action={logoutAction}>
            <button
              type="submit"
              className="rounded-md border border-border px-3 py-1.5 text-sm transition-colors hover:bg-surface-hover"
            >
              {dict.nav.logout}
            </button>
          </form>
        </header>
        <main className="flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}

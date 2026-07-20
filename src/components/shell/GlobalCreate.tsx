"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import {
  getNewIssueMeta,
  type NewIssueMeta,
} from "@/app/(app)/projects/[projectKey]/issues/actions";
import { NewIssueForm } from "@/components/issue/NewIssueForm";
import { Modal } from "@/components/ui/Modal";
import { PlusIcon } from "./icons";

interface ProjectLink {
  key: string;
  name: string;
}

/**
 * ปุ่ม Create กลางบน top bar — เปิดฟอร์มสร้างงานใน modal จากทุกหน้า.
 * เลือก/สลับโปรเจกต์ได้ในตัว; สร้างเสร็จปิด modal แล้ว refresh หน้าเดิม
 * (บอร์ด/ลิสต์ที่อยู่ข้างหลังอัปเดตเห็นการ์ดใหม่ทันที) — ไม่เด้งออกจาก context.
 */
export function GlobalCreate({
  projects,
  label,
}: {
  projects: ProjectLink[];
  label: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [projectKey, setProjectKey] = useState<string | null>(null);
  const [meta, setMeta] = useState<NewIssueMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentKey = pathname.match(/^\/projects\/([^/]+)/)?.[1] ?? null;

  // เลือกโปรเจกต์ + รีเซ็ตสถานะโหลด (เรียกจาก event handler เท่านั้น)
  function selectProject(key: string) {
    setProjectKey(key);
    setLoading(true);
    setMeta(null);
    setError(null);
  }

  function openModal() {
    const preferred =
      currentKey && projects.some((p) => p.key === currentKey)
        ? currentKey
        : projects[0].key;
    selectProject(preferred);
    setOpen(true);
  }

  // โหลด config ของโปรเจกต์ที่เลือก (ตอนเปิด / ตอนสลับโปรเจกต์)
  useEffect(() => {
    if (!open || !projectKey) return;
    let cancelled = false;
    getNewIssueMeta(projectKey).then((r) => {
      if (cancelled) return;
      if (r.error) setError(r.error);
      else setMeta(r.meta ?? null);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, projectKey]);

  function handleCreated() {
    setOpen(false);
    router.refresh();
  }

  // คีย์ลัด "c" เปิด Create modal จากทุกหน้า (สไตล์ Jira)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "c" && e.key !== "C") return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (open || projects.length === 0) return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        el?.isContentEditable
      )
        return;
      // มี modal/slide-over อื่นเปิดอยู่ → ไม่ซ้อน
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      openModal();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // openModal อ่าน currentKey (จาก pathname) + projects ที่เป็นค่าปัจจุบันของ render นี้
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pathname, projects]);

  // ยังไม่มีโปรเจกต์ → ปุ่มพาไปสร้างโปรเจกต์แทน
  if (projects.length === 0) {
    return (
      <Link
        href="/projects/new"
        aria-label={label}
        className="btn-coin btn-block flex min-h-11 items-center gap-1.5 border-[3px] border-border-strong px-3 py-1.5 text-sm font-bold sm:min-h-0 sm:px-4"
      >
        <PlusIcon className="h-4 w-4" />
        {/* จอแคบเหลือแค่ไอคอน เพื่อคืนพื้นที่ให้ช่องค้นหา */}
        <span className="hidden sm:inline">{label}</span>
      </Link>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        aria-label={label}
        className="btn-coin btn-block flex min-h-11 items-center gap-1.5 border-[3px] border-border-strong px-3 py-1.5 text-sm font-bold sm:min-h-0 sm:px-4"
      >
        <PlusIcon className="h-4 w-4" />
        {/* จอแคบเหลือแค่ไอคอน เพื่อคืนพื้นที่ให้ช่องค้นหา */}
        <span className="hidden sm:inline">{label}</span>
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title={label} size="lg">
        {projects.length > 1 && (
          <label className="mb-4 flex flex-col gap-1 text-sm">
            <span className="text-muted">โปรเจกต์</span>
            <select
              value={projectKey ?? ""}
              onChange={(e) => selectProject(e.target.value)}
              className="rounded-md border border-border bg-transparent px-3 py-2 outline-none focus:border-accent"
            >
              {projects.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.name} ({p.key})
                </option>
              ))}
            </select>
          </label>
        )}

        {loading && (
          <p className="py-8 text-center text-sm text-muted">กำลังโหลด…</p>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        {!loading && !error && meta && projectKey && (
          <NewIssueForm
            key={projectKey}
            projectKey={projectKey}
            issueTypes={meta.issueTypes}
            members={meta.members}
            parents={meta.parents}
            customFields={meta.customFields}
            onCreated={handleCreated}
          />
        )}
      </Modal>
    </>
  );
}

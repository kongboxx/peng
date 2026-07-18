"use client";

import { useEffect, useRef, useState } from "react";

import type {
  BoardFilterCriteria,
  SavedFilterView,
} from "@/server/services/saved-filter.service";

/**
 * ตัวกรองที่บันทึกไว้ (saved filters สไตล์ Jira) — ส่วนตัวต่อผู้ใช้ต่อโปรเจกต์.
 * กดชื่อเพื่อใช้เงื่อนไขซ้ำ, บันทึกเงื่อนไขปัจจุบัน, หรือลบทิ้ง.
 */
export function SavedFilters({
  projectKey,
  initial,
  current,
  hasActiveFilter,
  onApply,
}: {
  projectKey: string;
  initial: SavedFilterView[];
  /** เงื่อนไขที่ตั้งอยู่ตอนนี้ (ใช้ตอนกดบันทึก) */
  current: BoardFilterCriteria;
  hasActiveFilter: boolean;
  onApply: (criteria: BoardFilterCriteria) => void;
}) {
  const [filters, setFilters] = useState<SavedFilterView[]>(initial);
  const [open, setOpen] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) {
        setOpen(false);
        setNaming(false);
        setError(null);
      }
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  useEffect(() => {
    if (naming) nameRef.current?.focus();
  }, [naming]);

  async function save() {
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectKey}/filters`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed, criteria: current }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => null);
        throw new Error(b?.error?.message ?? "บันทึกไม่สำเร็จ");
      }
      const { filter } = (await res.json()) as { filter: SavedFilterView };
      setFilters((prev) =>
        [...prev, filter].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setName("");
      setNaming(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setError(null);
    const snapshot = filters;
    setFilters((prev) => prev.filter((f) => f.id !== id)); // optimistic
    try {
      const res = await fetch(`/api/filters/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
    } catch {
      setFilters(snapshot);
      setError("ลบไม่สำเร็จ");
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm transition-colors ${
          open
            ? "border-accent bg-accent-soft text-accent"
            : "border-border bg-background hover:bg-surface-hover"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="h-4 w-4"
        >
          <path
            d="M6 4h12M4 8h16M9 12h6M11 16h2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        ตัวกรองที่บันทึก
        {filters.length > 0 && (
          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-surface-hover px-1 text-[10px] font-semibold text-muted">
            {filters.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute z-20 mt-1 w-64 rounded-2xl border-2 border-border bg-background py-1 shadow-lg">
          {filters.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted">
              ยังไม่มีตัวกรองที่บันทึกไว้
            </p>
          ) : (
            <ul className="max-h-60 overflow-y-auto">
              {filters.map((f) => (
                <li
                  key={f.id}
                  className="group flex items-center gap-1 px-1.5 py-0.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onApply(f.criteria);
                      setOpen(false);
                    }}
                    className="min-w-0 flex-1 truncate rounded px-2 py-1 text-left text-sm hover:bg-surface-hover"
                    title={f.name}
                  >
                    {f.name}
                  </button>
                  <button
                    type="button"
                    aria-label={`ลบตัวกรอง ${f.name}`}
                    onClick={() => remove(f.id)}
                    className="rounded p-1 text-muted opacity-0 transition-opacity hover:bg-surface-hover hover:text-red-500 group-hover:opacity-100"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      className="h-3.5 w-3.5"
                    >
                      <path
                        d="M18 6 6 18M6 6l12 12"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-1 border-t border-border pt-1">
            {naming ? (
              <div className="flex flex-col gap-1 px-2 py-1.5">
                <input
                  ref={nameRef}
                  value={name}
                  disabled={busy}
                  maxLength={60}
                  placeholder="ตั้งชื่อตัวกรอง…"
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void save();
                    if (e.key === "Escape") {
                      setNaming(false);
                      setName("");
                    }
                  }}
                  className="rounded-md border border-border bg-background px-2 py-1 text-sm outline-none focus:border-accent"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void save()}
                    disabled={busy || !name.trim()}
                    className="rounded bg-accent px-2 py-1 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
                  >
                    {busy ? "กำลังบันทึก…" : "บันทึก"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNaming(false);
                      setName("");
                    }}
                    className="text-xs text-muted hover:text-foreground"
                  >
                    ยกเลิก
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={!hasActiveFilter}
                onClick={() => setNaming(true)}
                className="w-full px-3 py-1.5 text-left text-sm text-accent transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-transparent"
                title={
                  hasActiveFilter ? undefined : "ตั้งตัวกรองก่อนจึงจะบันทึกได้"
                }
              >
                + บันทึกตัวกรองปัจจุบัน
              </button>
            )}
            {error && (
              <p className="px-3 pb-1.5 text-xs text-red-500">{error}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

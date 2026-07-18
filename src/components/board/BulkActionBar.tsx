"use client";

import { useEffect, useRef, useState } from "react";

import { PRIORITIES } from "@/lib/constants";

export interface BulkChanges {
  assigneeId?: string | null;
  priority?: string;
  addLabels?: string[];
}

/** ปุ่ม + dropdown ใช้ซ้ำในแถบ bulk (ผู้รับผิดชอบ / ความสำคัญ) */
function MenuButton({
  label,
  disabled,
  children,
}: {
  label: string;
  disabled?: boolean;
  children: (close: () => void) => React.ReactNode;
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

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-sm transition-colors hover:bg-surface-hover disabled:opacity-50"
      >
        {label}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="h-3.5 w-3.5 text-muted"
        >
          <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className="absolute z-30 mt-1 max-h-72 w-56 overflow-y-auto rounded-2xl border-2 border-border bg-background py-1 shadow-lg">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

/**
 * แถบจัดการหลายงาน (bulk actions สไตล์ Jira) — โผล่เมื่อเลือกการ์ด ≥ 1 ใบ.
 * เปลี่ยนผู้รับผิดชอบ / ความสำคัญ / เพิ่มป้าย ให้ทุกงานที่เลือกพร้อมกัน.
 */
export function BulkActionBar({
  count,
  members,
  busy,
  onApply,
  onClear,
}: {
  count: number;
  members: { id: string; name: string }[];
  busy: boolean;
  onApply: (changes: BulkChanges) => void;
  onClear: () => void;
}) {
  const [labelDraft, setLabelDraft] = useState("");

  function addLabel() {
    const l = labelDraft.trim();
    if (!l || busy) return;
    onApply({ addLabels: [l] });
    setLabelDraft("");
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-accent bg-accent-soft px-3 py-2">
      <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-semibold text-white">
        {count}
      </span>
      <span className="text-sm font-medium text-accent">เลือกอยู่</span>

      <span className="mx-1 h-5 w-px bg-accent/30" />

      <MenuButton label="ผู้รับผิดชอบ" disabled={busy}>
        {(close) => (
          <>
            <button
              type="button"
              onClick={() => {
                onApply({ assigneeId: null });
                close();
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-muted hover:bg-surface-hover"
            >
              — ไม่มีผู้รับผิดชอบ —
            </button>
            {members.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onApply({ assigneeId: m.id });
                  close();
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-surface-hover"
              >
                <span className="truncate">{m.name}</span>
              </button>
            ))}
            {members.length === 0 && (
              <p className="px-3 py-2 text-xs text-muted">ไม่มีสมาชิก</p>
            )}
          </>
        )}
      </MenuButton>

      <MenuButton label="ความสำคัญ" disabled={busy}>
        {(close) => (
          <>
            {PRIORITIES.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  onApply({ priority: p });
                  close();
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-surface-hover"
              >
                {p}
              </button>
            ))}
          </>
        )}
      </MenuButton>

      <div className="flex items-center gap-1">
        <input
          value={labelDraft}
          disabled={busy}
          maxLength={40}
          placeholder="เพิ่มป้าย…"
          onChange={(e) => setLabelDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addLabel();
            }
          }}
          className="w-28 rounded-md border border-border bg-background px-2 py-1.5 text-sm outline-none focus:border-accent"
        />
        <button
          type="button"
          onClick={addLabel}
          disabled={busy || !labelDraft.trim()}
          className="rounded-md border border-border bg-background px-2 py-1.5 text-sm transition-colors hover:bg-surface-hover disabled:opacity-50"
        >
          + ป้าย
        </button>
      </div>

      <button
        type="button"
        onClick={onClear}
        className="ml-auto rounded-md px-2.5 py-1.5 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-foreground"
      >
        ยกเลิกการเลือก
      </button>
    </div>
  );
}

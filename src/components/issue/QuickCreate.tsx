"use client";

import { useEffect, useRef, useState } from "react";

import type { IssueTypeOption, PickerOption } from "./types";

export interface QuickCreateValues {
  summary: string;
  typeId: string;
  assigneeId: string | null;
  dueDate: string | null;
}

/**
 * ฟอร์มสร้างงานแบบเร็ว — ใช้ร่วมกันทั้งบอร์ดและ backlog
 *
 * หัวข้องานคือฟิลด์เดียวที่บังคับ ส่วนประเภท/ผู้รับผิดชอบ/กำหนดส่งเป็นทางลัด
 * ที่กรอกหรือไม่ก็ได้ (ค่าเริ่มต้น = ประเภทแรกของโปรเจกต์ ไม่มีผู้รับผิดชอบ
 * ไม่มีกำหนดส่ง) เพื่อไม่ให้การพิมพ์การ์ดรัว ๆ ช้าลงกว่าเดิม
 */
export function QuickCreate({
  issueTypes,
  members,
  defaultTypeId,
  onCreate,
  openSignal,
  label = "+ เพิ่มการ์ด",
  tone = "var(--accent)",
}: {
  issueTypes: IssueTypeOption[];
  members: PickerOption[];
  defaultTypeId: string;
  onCreate: (values: QuickCreateValues) => Promise<boolean>;
  /** เพิ่มค่าเพื่อสั่งเปิดจากภายนอก (แป้นพิมพ์ลัด) — ค่าเริ่ม 0 ไม่เปิดเอง */
  openSignal?: number;
  label?: string;
  /** สีประจำคอลัมน์/กลุ่ม — ใช้กับขอบตอนเปิด ให้รู้ว่ากำลังเพิ่มลงตรงไหน */
  tone?: string;
}) {
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState("");
  const [typeId, setTypeId] = useState(defaultTypeId);
  const [assigneeId, setAssigneeId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) ref.current?.focus();
  }, [open]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (openSignal) setOpen(true);
  }, [openSignal]);

  function reset(closeIt: boolean) {
    setSummary("");
    // ทางลัดที่เลือกไว้ค้างไว้ระหว่างพิมพ์การ์ดชุดเดียวกัน — คนมักเพิ่ม Bug
    // ให้คนเดิมหลายใบติดกัน ล้างทุกครั้งจะต้องเลือกใหม่ทุกใบ
    if (closeIt) {
      setOpen(false);
      setTypeId(defaultTypeId);
      setAssigneeId("");
      setDueDate("");
    }
  }

  async function submit() {
    const text = summary.trim();
    if (!text || busy) return;
    setBusy(true);
    const ok = await onCreate({
      summary: text,
      typeId,
      assigneeId: assigneeId || null,
      dueDate: dueDate || null,
    });
    setBusy(false);
    if (ok) {
      reset(false);
      ref.current?.focus();
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="border-2 border-dashed border-border px-2 py-1.5 text-left text-xs font-semibold text-muted transition-colors hover:border-border-strong hover:bg-surface-hover hover:text-foreground"
      >
        {label}
      </button>
    );
  }

  const selectClass =
    "min-w-0 border-2 border-border bg-background px-1.5 py-1 text-xs outline-none transition-colors focus:border-accent disabled:opacity-60";

  return (
    <div
      className="rise-in flex flex-col gap-2 border-[3px] bg-surface p-2"
      style={{ borderColor: tone }}
    >
      <textarea
        ref={ref}
        rows={2}
        value={summary}
        disabled={busy}
        placeholder="พิมพ์หัวข้องาน แล้วกด Enter"
        className="resize-none bg-transparent text-sm leading-snug outline-none"
        onChange={(e) => setSummary(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void submit();
          }
          if (e.key === "Escape") reset(true);
        }}
      />

      {/* ทางลัด — ทั้งหมด optional ข้ามได้ด้วยการกด Enter ตั้งแต่ช่องหัวข้อ */}
      <div className="grid grid-cols-2 gap-1.5">
        <select
          value={typeId}
          disabled={busy}
          aria-label="ประเภทงาน"
          onChange={(e) => setTypeId(e.target.value)}
          className={selectClass}
        >
          {issueTypes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.icon} {t.name}
            </option>
          ))}
        </select>
        <select
          value={assigneeId}
          disabled={busy}
          aria-label="ผู้รับผิดชอบ"
          onChange={(e) => setAssigneeId(e.target.value)}
          className={selectClass}
        >
          <option value="">— ผู้รับผิดชอบ —</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dueDate}
          disabled={busy}
          aria-label="กำหนดส่ง"
          onChange={(e) => setDueDate(e.target.value)}
          className={`${selectClass} col-span-2`}
        />
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void submit()}
          disabled={busy || !summary.trim()}
          className="btn-block border-2 border-border-strong bg-accent px-2.5 py-1 text-xs font-bold text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {busy ? "กำลังสร้าง…" : "สร้าง"}
        </button>
        <button
          type="button"
          onClick={() => reset(true)}
          className="text-xs font-semibold text-muted hover:text-foreground"
        >
          ยกเลิก
        </button>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  closestCorners,
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import type { BoardSprintInfo } from "@/server/services/board.service";
import { SavedFilters } from "./SavedFilters";
import { BulkActionBar, type BulkChanges } from "./BulkActionBar";
import { Avatar } from "@/components/ui/Avatar";
import { type StatusCategory } from "@/lib/constants";
import {
  addColumnAction,
  renameColumnAction,
  deleteColumnAction,
  moveColumnAction,
  setColumnWipLimitAction,
} from "@/app/(app)/projects/[projectKey]/board/actions";
import type {
  BoardFilterCriteria,
  SavedFilterView,
} from "@/server/services/saved-filter.service";
import type { BulkPatch } from "@/server/services/bulk.service";

export interface BoardCard {
  _id: string;
  key: string;
  summary: string;
  typeId: string;
  statusId: string;
  statusCategory: string;
  priority: string;
  assigneeId: string | null;
  storyPoints: number | null;
  labels: string[];
  rank: string;
  version: number;
}

export interface BoardColumn {
  _id: string;
  name: string;
  statusIds: string[];
  order: number;
  wipLimit: number | null;
  cards: BoardCard[];
}

interface Props {
  projectKey: string;
  columns: BoardColumn[];
  boardType: "kanban" | "scrum";
  activeSprint: BoardSprintInfo | null;
  typeIcons: Record<string, string>;
  typeNames: Record<string, string>;
  memberNames: Record<string, string>;
  memberImages: Record<string, string | null>;
  canTransition: boolean;
  canCreateIssue: boolean;
  canManageColumns: boolean;
  canManageSprint: boolean;
  defaultTypeId: string;
  savedFilters: SavedFilterView[];
}

/** ตัวจัดการคอลัมน์ (เปลี่ยนชื่อ/ย้าย/ลบ) — ผูกกับคอลัมน์เดียว, ส่งลงหัวคอลัมน์ */
interface ColumnManage {
  isFirst: boolean;
  isLast: boolean;
  busy: boolean;
  onRename: (name: string) => void;
  onMove: (dir: "left" | "right") => void;
  onDelete: () => void;
}

const PRIORITY_COLOR: Record<string, string> = {
  Highest: "bg-red-500",
  High: "bg-orange-500",
  Medium: "bg-yellow-500",
  Low: "bg-sky-500",
  Lowest: "bg-slate-400",
};

const PRIORITY_ORDER = ["Highest", "High", "Medium", "Low", "Lowest"];

const UNASSIGNED = "__unassigned__";

// ── swimlane (แบ่งแถวสไตล์ Jira) ── เก็บใน localStorage ต่อโปรเจกต์ (WIP limit อยู่ฝั่ง server)
type SwimlaneKey = "none" | "assignee" | "priority" | "type";

interface Lane {
  key: string;
  label: string;
  icon?: string;
  avatarId?: string;
  avatarImage?: string | null;
}

const swimlaneStoreKey = (projectKey: string) =>
  `peng:board:${projectKey}:swimlane`;

function loadSwimlane(projectKey: string): SwimlaneKey {
  if (typeof window === "undefined") return "none";
  const v = window.localStorage.getItem(swimlaneStoreKey(projectKey));
  return v === "assignee" || v === "priority" || v === "type" ? v : "none";
}

interface FilterOption {
  value: string;
  label: string;
  icon?: string;
  image?: string | null;
}

/** dropdown กรองแบบเลือกได้หลายค่า (Type / Label / Priority) */
function FilterDropdown({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: FilterOption[];
  selected: Set<string>;
  onToggle: (value: string) => void;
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

  if (options.length === 0) return null;
  const count = selected.size;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm transition-colors ${
          count > 0
            ? "border-accent bg-accent-soft text-accent"
            : "border-border bg-background hover:bg-surface-hover"
        }`}
      >
        {label}
        {count > 0 && (
          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">
            {count}
          </span>
        )}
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
        <div className="absolute z-20 mt-1 max-h-72 w-52 overflow-y-auto rounded-2xl border-2 border-border bg-background py-1 shadow-lg">
          {options.map((o) => (
            <label
              key={o.value}
              className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-surface-hover"
            >
              <input
                type="checkbox"
                checked={selected.has(o.value)}
                onChange={() => onToggle(o.value)}
                className="accent-accent"
              />
              {o.icon && <span>{o.icon}</span>}
              <span className="truncate">{o.label}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/** ป้ายวันคงเหลือของ sprint — nowMs = เวลาปัจจุบัน (null ก่อน mount) */
function sprintDaysRemainingLabel(
  nowMs: number | null,
  endDate: string | null,
): string | null {
  if (nowMs === null || !endDate) return null;
  const days = Math.ceil((new Date(endDate).getTime() - nowMs) / 86400000);
  if (days > 1) return `เหลือ ${days} วัน`;
  if (days === 1) return "เหลือ 1 วัน";
  if (days === 0) return "วันสุดท้าย";
  return `เลยกำหนด ${Math.abs(days)} วัน`;
}

// สี label — เลือกจาก hash ของสตริง ให้คงที่ต่อป้าย (avatar ใช้ shared component)
function hashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function LabelChip({ label }: { label: string }) {
  const hue = hashCode(label) % 360;
  return (
    <span
      className="rounded-sm px-1.5 py-0.5 text-[10px] font-medium leading-none"
      style={{
        backgroundColor: `hsl(${hue} 70% 92%)`,
        color: `hsl(${hue} 55% 30%)`,
      }}
    >
      {label}
    </span>
  );
}

/** ปรับค่าการ์ดตาม bulk changes (optimistic ก่อน server ตอบ) */
function applyChangeToCard(card: BoardCard, changes: BulkChanges): BoardCard {
  const next = { ...card };
  if (changes.assigneeId !== undefined) next.assigneeId = changes.assigneeId;
  if (changes.priority !== undefined) next.priority = changes.priority;
  if (changes.addLabels?.length) {
    const set = new Set(next.labels);
    for (const l of changes.addLabels) set.add(l);
    next.labels = [...set];
  }
  return next;
}

interface CardVisualProps {
  card: BoardCard;
  icon?: string;
  assigneeId?: string | null;
  assigneeName?: string;
  assigneeImage?: string | null;
  projectKey: string;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  /** แก้หัวข้อในการ์ดได้เลย (สิทธิ์ issue:write) — คืน false ถ้าบันทึกไม่ผ่าน */
  editableSummary?: boolean;
  onRenameCard?: (card: BoardCard, summary: string) => Promise<boolean>;
}

/** เนื้อการ์ด (ไม่มี dnd) — ใช้ทั้งบนบอร์ดและใน DragOverlay */
function CardBody({
  card,
  icon,
  assigneeId,
  assigneeName,
  assigneeImage,
  projectKey,
  selectable = false,
  selected = false,
  onToggleSelect,
  editableSummary = false,
  onRenameCard,
}: CardVisualProps) {
  const canEditSummary = editableSummary && !!onRenameCard;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(card.summary);
  const [saving, setSaving] = useState(false);
  const summaryRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editing) {
      summaryRef.current?.focus();
      summaryRef.current?.select();
    }
  }, [editing]);

  function startEdit() {
    if (!canEditSummary) return;
    setDraft(card.summary);
    setEditing(true);
  }

  async function commitEdit() {
    const text = draft.trim();
    if (saving) return;
    if (!text || text === card.summary) {
      setEditing(false);
      return;
    }
    setSaving(true);
    const ok = await onRenameCard!(card, text);
    setSaving(false);
    if (ok) setEditing(false);
  }

  // กันไม่ให้ pointer/คลิกในโซนแก้ไขไปโดน dnd หรือคลิกเปิดการ์ด
  const stop = {
    onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
    onClick: (e: React.MouseEvent) => e.stopPropagation(),
  };

  return (
    <>
      {selectable && (
        <input
          type="checkbox"
          checked={selected}
          aria-label={`เลือกการ์ด ${card.key}`}
          onChange={() => onToggleSelect?.(card._id)}
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute right-2 top-2 h-4 w-4 cursor-pointer accent-accent transition-opacity ${
            selected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
          }`}
        />
      )}
      {card.labels.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {card.labels.map((l) => (
            <LabelChip key={l} label={l} />
          ))}
        </div>
      )}

      {editing ? (
        <textarea
          ref={summaryRef}
          rows={2}
          value={draft}
          disabled={saving}
          aria-label={`หัวข้อของ ${card.key}`}
          {...stop}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => void commitEdit()}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void commitEdit();
            }
            if (e.key === "Escape") {
              e.preventDefault();
              setDraft(card.summary);
              setEditing(false);
            }
          }}
          className="resize-none rounded-sm border border-accent bg-background px-1 py-0.5 text-sm leading-snug outline-none disabled:opacity-60"
        />
      ) : (
        // ไม่ใช้ดับเบิลคลิกแก้หัวข้อ — คลิกแรกจะเปิดการ์ดไปก่อนแล้ว ใช้ปุ่มดินสอแทน
        <p className="text-sm leading-snug">{card.summary}</p>
      )}

      <div className="flex items-center gap-2 text-xs text-muted">
        <span title="ประเภทงาน">{icon}</span>
        <Link
          href={`/projects/${projectKey}/issues/${card.key}`}
          className="font-mono hover:text-accent hover:underline"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {card.key}
        </Link>
        {canEditSummary && !editing && (
          <button
            type="button"
            aria-label={`แก้หัวข้อของ ${card.key}`}
            title="แก้หัวข้อ"
            {...stop}
            onClick={(e) => {
              e.stopPropagation();
              startEdit();
            }}
            className="rounded p-0.5 opacity-0 transition-opacity hover:bg-surface-hover hover:text-foreground group-hover:opacity-100"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-3.5 w-3.5"
            >
              <path
                d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}

        <span className="ml-auto flex items-center gap-2">
          {card.storyPoints != null && (
            <span
              className="flex h-5 min-w-5 items-center justify-center rounded-full bg-surface-hover px-1.5 text-[11px] font-semibold text-muted"
              title={`Story points: ${card.storyPoints}`}
            >
              {card.storyPoints}
            </span>
          )}
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              PRIORITY_COLOR[card.priority] ?? "bg-foreground/30"
            }`}
            title={`Priority: ${card.priority}`}
          />
          {assigneeId && (
            <Avatar
              id={assigneeId}
              name={assigneeName ?? assigneeId}
              image={assigneeImage}
            />
          )}
        </span>
      </div>
    </>
  );
}

const cardShellClass = (selected: boolean, draggable: boolean) =>
  `group relative flex flex-col gap-2 rounded-xl border-2 bg-background p-3 shadow-sm transition-shadow hover:shadow-md ${
    selected ? "border-accent ring-1 ring-accent" : "border-border"
  } ${draggable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"}`;

/** คลิกการ์ด = เปิดรายละเอียด, กดค้างแล้วลาก = ลาก (สไตล์ Jira).
 *  แยกกันด้วยระยะที่เมาส์ขยับ — ขยับเกิน 4px ถือว่าลาก ไม่ใช่คลิก
 *  (ต่ำกว่า activationConstraint 6px ของ PointerSensor จึงไม่มีช่วงคาบเกี่ยว) */
function useCardOpen(projectKey: string, cardKey: string) {
  const router = useRouter();
  const downRef = useRef<{ x: number; y: number } | null>(null);
  const href = `/projects/${projectKey}/issues/${cardKey}`;

  return {
    // capture phase — ไม่ชนกับ onPointerDown ของ dnd-kit ที่ spread ทีหลัง
    onPointerDownCapture: (e: React.PointerEvent) => {
      downRef.current = { x: e.clientX, y: e.clientY };
    },
    onClick: (e: React.MouseEvent) => {
      // ปุ่ม/ลิงก์/ช่องกรอกในการ์ดทำงานของตัวเองไป
      if ((e.target as HTMLElement).closest("a,button,input,textarea,select")) {
        return;
      }
      const down = downRef.current;
      downRef.current = null;
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) {
        return; // ลากมา ไม่ใช่คลิก
      }
      router.push(href);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && e.target === e.currentTarget) {
        e.preventDefault();
        router.push(href);
      }
    },
  };
}

/** การ์ดโหมดปกติ — sortable: แทรกตำแหน่ง + จัดลำดับในคอลัมน์ได้ (Jira-style) */
function SortableCard(props: CardVisualProps & { draggable: boolean }) {
  const { card, selected = false, draggable } = props;
  const open = useCardOpen(props.projectKey, card.key);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: card._id,
    data: { card, type: "card" },
    disabled: !draggable,
  });

  return (
    <div
      ref={setNodeRef}
      data-testid="board-card"
      data-key={card.key}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        // ซ่อนการ์ดต้นทางไว้เป็น "ช่องว่าง" ให้เห็นตำแหน่งที่จะวาง (DragOverlay ตามเมาส์)
        opacity: isDragging ? 0 : 1,
      }}
      className={cardShellClass(selected, draggable)}
      {...(draggable
        ? { ...listeners, ...attributes }
        : { role: "button", tabIndex: 0 })}
      {...open}
    >
      <CardBody {...props} />
    </div>
  );
}

/** การ์ดโหมด swimlane — draggable ธรรมดา (ลากข้ามคอลัมน์เปลี่ยนสถานะ) */
function DraggableCard(props: CardVisualProps & { draggable: boolean }) {
  const { card, selected = false, draggable } = props;
  const open = useCardOpen(props.projectKey, card.key);
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: card._id,
    data: { card },
    disabled: !draggable,
  });

  return (
    <div
      ref={setNodeRef}
      data-testid="board-card"
      data-key={card.key}
      className={`${cardShellClass(selected, draggable)} ${
        isDragging ? "opacity-40" : ""
      }`}
      {...(draggable
        ? { ...listeners, ...attributes }
        : { role: "button", tabIndex: 0 })}
      {...open}
    >
      <CardBody {...props} />
    </div>
  );
}

function QuickAdd({
  onCreate,
  openSignal,
}: {
  onCreate: (summary: string) => Promise<boolean>;
  openSignal?: number;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) ref.current?.focus();
  }, [open]);

  // เปิดจากแป้นพิมพ์ลัด (c) — openSignal เพิ่มค่าทุกครั้งที่กด, ค่าเริ่ม 0 ไม่เปิดเอง
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (openSignal) setOpen(true);
  }, [openSignal]);

  async function submit() {
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    const ok = await onCreate(text);
    setBusy(false);
    if (ok) {
      setDraft("");
      ref.current?.focus();
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-md px-2 py-1.5 text-left text-xs text-muted transition-colors hover:bg-surface-hover hover:text-foreground"
      >
        + เพิ่มการ์ด
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-1 rounded-lg border border-accent bg-background p-2 shadow-sm">
      <textarea
        ref={ref}
        rows={2}
        value={draft}
        disabled={busy}
        placeholder="พิมพ์หัวข้องาน แล้วกด Enter"
        className="resize-none rounded-sm bg-transparent text-sm outline-none"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void submit();
          }
          if (e.key === "Escape") {
            setOpen(false);
            setDraft("");
          }
        }}
        onBlur={() => {
          if (!draft.trim()) setOpen(false);
        }}
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void submit()}
          disabled={busy || !draft.trim()}
          className="rounded bg-accent px-2 py-1 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {busy ? "กำลังสร้าง…" : "สร้าง"}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setDraft("");
          }}
          className="text-xs text-muted hover:text-foreground"
        >
          ยกเลิก
        </button>
      </div>
    </div>
  );
}

/** badge นับการ์ด + ตั้งค่า WIP limit (คลิกเพื่อกำหนด/ล้าง) สไตล์ Jira.
 *  canEdit=false → แสดงอย่างเดียว (คงสีแดงเตือน แต่กดตั้งค่าไม่ได้) */
function WipBadge({
  count,
  limit,
  onSet,
  canEdit,
}: {
  count: number;
  limit?: number;
  onSet: (limit: number | null) => void;
  canEdit: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const over = limit != null && count > limit;
  const label = limit != null ? `${count}/${limit}` : count;
  const ariaLabel = `จำนวนการ์ด ${count}${limit != null ? ` จากลิมิต ${limit}` : ""}`;

  // อ่านอย่างเดียว (ไม่ใช่ Manager) — คงสีแดงเตือน แต่ไม่มี popover ตั้งค่า
  if (!canEdit) {
    return (
      <span
        aria-label={ariaLabel}
        className={`rounded-full px-2 text-xs font-medium ${
          over ? "bg-red-500 text-white" : "bg-surface-hover text-muted"
        }`}
      >
        {label}
      </span>
    );
  }

  function openEditor() {
    setDraft(limit ? String(limit) : ""); // เริ่มค่าจากลิมิตปัจจุบันทุกครั้งที่เปิด
    setOpen((o) => !o);
  }

  function save() {
    const n = Number.parseInt(draft, 10);
    onSet(Number.isFinite(n) && n > 0 ? n : null);
    setOpen(false);
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={openEditor}
        title="ตั้งค่าลิมิต WIP"
        aria-label={ariaLabel}
        className={`rounded-full px-2 text-xs font-medium transition-colors ${
          over
            ? "bg-red-500 text-white"
            : "bg-surface-hover text-muted hover:text-foreground"
        }`}
      >
        {label}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-44 rounded-2xl border-2 border-border bg-background p-2 shadow-lg">
          <label className="mb-1 block text-[11px] text-muted">
            จำกัดจำนวนงาน (WIP)
          </label>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={1}
              value={draft}
              autoFocus
              placeholder="ไม่จำกัด"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  save();
                }
                if (e.key === "Escape") setOpen(false);
              }}
              className="w-full rounded-md border border-border bg-background px-2 py-1 text-sm outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={save}
              className="rounded-md bg-accent px-2 py-1 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
            >
              ตั้ง
            </button>
          </div>
          {limit != null && (
            <button
              type="button"
              onClick={() => {
                onSet(null);
                setOpen(false);
              }}
              className="mt-1.5 text-[11px] text-muted transition-colors hover:text-foreground"
            >
              ล้างลิมิต
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** เมนู "⋯" จัดการคอลัมน์ (เปลี่ยนชื่อ/ย้ายซ้าย-ขวา/ลบ) — เฉพาะสิทธิ์ Manager+ */
function ColumnManageMenu({
  isFirst,
  isLast,
  busy,
  onStartRename,
  onMove,
  onDelete,
}: {
  isFirst: boolean;
  isLast: boolean;
  busy: boolean;
  onStartRename: () => void;
  onMove: (dir: "left" | "right") => void;
  onDelete: () => void;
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

  const item =
    "flex w-full items-center gap-2 px-3 py-1.5 text-left transition-colors hover:bg-surface-hover disabled:opacity-40 disabled:hover:bg-transparent";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={busy}
        aria-label="ตัวเลือกคอลัมน์"
        title="ตัวเลือกคอลัมน์"
        className="flex h-6 w-6 items-center justify-center rounded text-muted transition-colors hover:bg-surface-hover hover:text-foreground disabled:opacity-50"
      >
        ⋯
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-40 rounded-2xl border-2 border-border bg-background py-1 text-sm shadow-lg">
          <button
            type="button"
            className={item}
            onClick={() => {
              setOpen(false);
              onStartRename();
            }}
          >
            เปลี่ยนชื่อ
          </button>
          <button
            type="button"
            className={item}
            disabled={isFirst}
            onClick={() => {
              setOpen(false);
              onMove("left");
            }}
          >
            ← ย้ายซ้าย
          </button>
          <button
            type="button"
            className={item}
            disabled={isLast}
            onClick={() => {
              setOpen(false);
              onMove("right");
            }}
          >
            ย้ายขวา →
          </button>
          <div className="my-1 border-t border-border" />
          <button
            type="button"
            className={`${item} text-red-600 dark:text-red-400`}
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
          >
            ลบคอลัมน์
          </button>
        </div>
      )}
    </div>
  );
}

/** หัวคอลัมน์ (ชื่อ + WipBadge + เมนูจัดการ) — ใช้ทั้งโหมดปกติและแถวหัว swimlane */
function ColumnHeader({
  name,
  count,
  limit,
  onSetLimit,
  manage,
}: {
  name: string;
  count: number;
  limit?: number;
  onSetLimit: (limit: number | null) => void;
  manage?: ColumnManage;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);

  function commit() {
    setEditing(false);
    const v = draft.trim();
    if (v && v !== name) manage?.onRename(v);
  }

  return (
    <div className="flex items-center justify-between gap-1 px-1">
      {editing ? (
        <input
          autoFocus
          value={draft}
          aria-label="ชื่อคอลัมน์"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
            if (e.key === "Escape") {
              setDraft(name);
              setEditing(false);
            }
          }}
          className="w-full rounded border border-accent bg-background px-1 py-0.5 text-xs font-semibold uppercase tracking-wide outline-none"
        />
      ) : (
        <h3 className="truncate rounded-full bg-surface-hover px-2.5 py-1 font-display text-[11px] font-semibold tracking-wide text-muted uppercase">
          {name}
        </h3>
      )}
      <div className="flex shrink-0 items-center gap-1">
        <WipBadge
          count={count}
          limit={limit}
          onSet={onSetLimit}
          canEdit={!!manage}
        />
        {manage && !editing && (
          <ColumnManageMenu
            isFirst={manage.isFirst}
            isLast={manage.isLast}
            busy={manage.busy}
            onStartRename={() => {
              setDraft(name);
              setEditing(true);
            }}
            onMove={manage.onMove}
            onDelete={manage.onDelete}
          />
        )}
      </div>
    </div>
  );
}

/** ตัวคอลัมน์ (droppable + การ์ด) — droppableId ต่างกันต่อ lane เพื่อไม่ชนกัน.
 *  variant "sortable" (โหมดปกติ) = แทรกตำแหน่ง+จัดลำดับ; "draggable" (swimlane) = ลากข้ามคอลัมน์ */
function ColumnBody({
  droppableId,
  column,
  cards,
  overLimit,
  variant,
  typeIcons,
  memberNames,
  memberImages,
  canTransition,
  projectKey,
  selectable,
  selectedIds,
  onToggleSelect,
  onRenameCard,
  quickAdd,
}: {
  droppableId: string;
  column: BoardColumn;
  cards: BoardCard[];
  overLimit: boolean;
  variant: "sortable" | "draggable";
  typeIcons: Record<string, string>;
  memberNames: Record<string, string>;
  memberImages: Record<string, string | null>;
  canTransition: boolean;
  projectKey: string;
  selectable: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onRenameCard?: (card: BoardCard, summary: string) => Promise<boolean>;
  quickAdd?: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: droppableId,
    data: { column, type: "column" },
  });

  const cardEls = cards.map((c) => {
    const CardComp = variant === "sortable" ? SortableCard : DraggableCard;
    return (
      <CardComp
        key={c._id}
        card={c}
        icon={typeIcons[c.typeId]}
        assigneeId={c.assigneeId}
        assigneeName={c.assigneeId ? memberNames[c.assigneeId] : undefined}
        assigneeImage={c.assigneeId ? memberImages[c.assigneeId] : undefined}
        draggable={canTransition}
        projectKey={projectKey}
        selectable={selectable}
        selected={selectedIds.has(c._id)}
        onToggleSelect={onToggleSelect}
        editableSummary={selectable}
        onRenameCard={onRenameCard}
      />
    );
  });

  return (
    <div
      ref={setNodeRef}
      data-testid="board-column"
      data-name={column.name}
      // flex-1 = พื้นหลังคอลัมน์ยืดเท่ากับคอลัมน์ที่การ์ดเยอะสุดในแถวเดียวกัน
      className={`flex min-h-24 flex-1 flex-col gap-2 rounded-2xl border-2 p-2.5 transition-colors ${
        isOver
          ? "border-accent bg-accent-soft"
          : overLimit
            ? "border-fire/50 bg-fire-soft"
            : "border-border bg-surface"
      }`}
    >
      {variant === "sortable" ? (
        <SortableContext
          items={cards.map((c) => c._id)}
          strategy={verticalListSortingStrategy}
        >
          {cardEls}
        </SortableContext>
      ) : (
        cardEls
      )}
      {cards.length === 0 && (
        <p className="px-1 py-3 text-center text-xs text-muted/70">ว่าง</p>
      )}
      {quickAdd}
    </div>
  );
}

/** หัว swimlane — คลิกเพื่อพับ/กางแถว พร้อมตัวนับการ์ดในแถว */
function LaneHeader({
  lane,
  count,
  collapsed,
  onToggle,
}: {
  lane: Lane;
  count: number;
  collapsed: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={!collapsed}
      className="flex w-full items-center gap-2 rounded-md bg-surface px-2 py-1.5 text-left transition-colors hover:bg-surface-hover"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        className={`h-3.5 w-3.5 text-muted transition-transform ${
          collapsed ? "-rotate-90" : ""
        }`}
      >
        <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {lane.avatarId ? (
        <Avatar id={lane.avatarId} name={lane.label} image={lane.avatarImage} />
      ) : lane.icon ? (
        <span className="text-sm">{lane.icon}</span>
      ) : null}
      <span className="text-sm font-medium">{lane.label}</span>
      <span className="rounded-full bg-surface-hover px-2 text-xs text-muted">
        {count}
      </span>
    </button>
  );
}

function Column({
  column,
  wipLimit,
  onSetLimit,
  typeIcons,
  memberNames,
  memberImages,
  canTransition,
  canCreateIssue,
  projectKey,
  onCreate,
  selectable,
  selectedIds,
  onToggleSelect,
  onRenameCard,
  openQuickAddSignal,
  manage,
}: {
  column: BoardColumn;
  wipLimit?: number;
  onSetLimit: (limit: number | null) => void;
  typeIcons: Record<string, string>;
  memberNames: Record<string, string>;
  memberImages: Record<string, string | null>;
  canTransition: boolean;
  canCreateIssue: boolean;
  projectKey: string;
  onCreate: (column: BoardColumn, summary: string) => Promise<boolean>;
  selectable: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onRenameCard?: (card: BoardCard, summary: string) => Promise<boolean>;
  openQuickAddSignal?: number;
  manage?: ColumnManage;
}) {
  const overLimit = wipLimit != null && column.cards.length > wipLimit;

  return (
    <div className="flex w-72 shrink-0 flex-col gap-2">
      <ColumnHeader
        name={column.name}
        count={column.cards.length}
        limit={wipLimit}
        onSetLimit={onSetLimit}
        manage={manage}
      />
      <ColumnBody
        droppableId={column._id}
        column={column}
        cards={column.cards}
        overLimit={overLimit}
        variant="sortable"
        typeIcons={typeIcons}
        memberNames={memberNames}
        memberImages={memberImages}
        canTransition={canTransition}
        projectKey={projectKey}
        selectable={selectable}
        selectedIds={selectedIds}
        onToggleSelect={onToggleSelect}
        onRenameCard={onRenameCard}
        quickAdd={
          canCreateIssue ? (
            <QuickAdd
              onCreate={(summary) => onCreate(column, summary)}
              openSignal={openQuickAddSignal}
            />
          ) : undefined
        }
      />
    </div>
  );
}

/** คอลัมน์ผี "+ เพิ่มคอลัมน์" ท้ายบอร์ด — กรอกชื่อ + เลือกหมวด (สไตล์ Jira) */
function AddColumn({
  busy,
  onAdd,
}: {
  busy: boolean;
  onAdd: (name: string, category: StatusCategory) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<StatusCategory>("IN_PROGRESS");
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) ref.current?.focus();
  }, [open]);

  async function submit() {
    const v = name.trim();
    if (!v || busy) return;
    const ok = await onAdd(v, category);
    if (ok) {
      setName("");
      setCategory("IN_PROGRESS");
      setOpen(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-10 w-72 shrink-0 items-center justify-center gap-1 rounded-lg border border-dashed border-border text-sm text-muted transition-colors hover:border-accent hover:text-accent"
      >
        + เพิ่มคอลัมน์
      </button>
    );
  }

  return (
    <div className="flex w-72 shrink-0 flex-col gap-2 rounded-lg border border-accent bg-background p-2 shadow-sm">
      <input
        ref={ref}
        value={name}
        placeholder="ชื่อคอลัมน์"
        aria-label="ชื่อคอลัมน์ใหม่"
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void submit();
          }
          if (e.key === "Escape") {
            setOpen(false);
            setName("");
          }
        }}
        className="rounded-md border border-border bg-background px-2 py-1.5 text-sm outline-none focus:border-accent"
      />
      <label className="flex items-center justify-between gap-2 text-xs text-muted">
        หมวด
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as StatusCategory)}
          aria-label="หมวดสถานะ"
          className="rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground outline-none focus:border-accent"
        >
          <option value="TODO">To Do</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="DONE">Done</option>
        </select>
      </label>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void submit()}
          disabled={busy || !name.trim()}
          className="rounded bg-accent px-2 py-1 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {busy ? "กำลังเพิ่ม…" : "เพิ่ม"}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setName("");
          }}
          className="text-xs text-muted hover:text-foreground"
        >
          ยกเลิก
        </button>
      </div>
    </div>
  );
}

/** overlay รายการแป้นพิมพ์ลัด (เปิดด้วย ? สไตล์ Jira) */
function KeyboardHelp({ onClose }: { onClose: () => void }) {
  const rows: { keys: string[]; desc: string }[] = [
    { keys: ["/"], desc: "ไปที่ช่องกรองการ์ด" },
    { keys: ["c"], desc: "สร้างงานใหม่" },
    { keys: ["Esc"], desc: "ล้างการเลือก / ตัวกรอง / ปิดหน้าต่าง" },
    { keys: ["?"], desc: "เปิด/ปิด แป้นพิมพ์ลัด" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="แป้นพิมพ์ลัด"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl border border-border bg-background p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold">แป้นพิมพ์ลัด</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิด"
            className="rounded-md px-1.5 text-muted transition-colors hover:bg-surface-hover hover:text-foreground"
          >
            ✕
          </button>
        </div>
        <ul className="flex flex-col gap-2.5">
          {rows.map((r) => (
            <li
              key={r.desc}
              className="flex items-center justify-between gap-4 text-sm"
            >
              <span className="text-muted">{r.desc}</span>
              <span className="flex gap-1">
                {r.keys.map((k) => (
                  <kbd
                    key={k}
                    className="min-w-6 rounded-md border border-border bg-surface px-1.5 py-0.5 text-center font-mono text-xs text-foreground shadow-sm"
                  >
                    {k}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// บอร์ด: scrum กรองตาม sprint active + DnD แบบ Jira (แทรกตำแหน่ง/จัดลำดับด้วย rank)
export default function BoardClient({
  projectKey,
  columns: initialColumns,
  boardType,
  activeSprint,
  typeIcons,
  typeNames,
  memberNames,
  memberImages,
  canTransition,
  canCreateIssue,
  canManageColumns,
  canManageSprint,
  defaultTypeId,
  savedFilters,
}: Props) {
  const router = useRouter();
  const [columns, setColumns] = useState<BoardColumn[]>(initialColumns);
  const [activeCard, setActiveCard] = useState<BoardCard | null>(null);
  const [completingSprint, setCompletingSprint] = useState(false);
  const [confirmComplete, setConfirmComplete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [colBusy, setColBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    id: string;
    name: string;
  } | null>(null);

  // sync จาก server เมื่อ props เปลี่ยน (เช่น สร้างงานจาก modal → router.refresh()).
  // initialColumns เปลี่ยน reference เฉพาะตอน server re-render — ไม่ชนกับ optimistic DnD ระหว่างเฟรม
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setColumns(initialColumns);
  }, [initialColumns]);

  // ── multi-select + bulk edit ── เลือกได้เมื่อมีสิทธิ์ issue:write (เท่ากับ canCreateIssue)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  // ── keyboard shortcuts (สไตล์ Jira) ──
  const searchRef = useRef<HTMLInputElement>(null);
  const [showHelp, setShowHelp] = useState(false);

  // ── swimlane (เก็บใน localStorage) ── WIP limit ย้ายไปเก็บฝั่ง server แล้ว
  const [swimlane, setSwimlane] = useState<SwimlaneKey>("none");
  const [collapsedLanes, setCollapsedLanes] = useState<Set<string>>(new Set());

  // โหลดค่าที่บันทึกไว้หลัง mount (กัน hydration mismatch — server ไม่รู้จัก localStorage)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSwimlane(loadSwimlane(projectKey));
  }, [projectKey]);

  function changeSwimlane(v: SwimlaneKey) {
    setSwimlane(v);
    setCollapsedLanes(new Set());
    if (typeof window !== "undefined") {
      window.localStorage.setItem(swimlaneStoreKey(projectKey), v);
    }
  }

  function setWipLimit(colId: string, limit: number | null) {
    void runColumnAction(() =>
      setColumnWipLimitAction(projectKey, colId, limit),
    );
  }

  function toggleLane(key: string) {
    setCollapsedLanes((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  // แถวของการ์ดตาม swimlane ปัจจุบัน
  function laneKeyOf(card: BoardCard): string {
    if (swimlane === "assignee") return card.assigneeId ?? UNASSIGNED;
    if (swimlane === "priority") return card.priority;
    if (swimlane === "type") return card.typeId;
    return "";
  }

  const members = useMemo(
    () =>
      Object.entries(memberNames)
        .map(([id, name]) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [memberNames],
  );

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  // ── จัดการคอลัมน์ (Manager+) ── server action + refresh (โครงสร้างแก้ไม่บ่อย)
  async function runColumnAction(
    fn: () => Promise<{ ok: true } | { error: string }>,
  ): Promise<boolean> {
    if (colBusy) return false;
    setColBusy(true);
    setError(null);
    try {
      const res = await fn();
      if ("error" in res) {
        setError(res.error);
        return false;
      }
      router.refresh();
      return true;
    } finally {
      setColBusy(false);
    }
  }

  const addColumn = (name: string, category: StatusCategory) =>
    runColumnAction(() => addColumnAction(projectKey, { name, category }));
  const renameColumn = (id: string, name: string) =>
    void runColumnAction(() => renameColumnAction(projectKey, id, name));
  const moveColumn = (id: string, dir: "left" | "right") =>
    void runColumnAction(() => moveColumnAction(projectKey, id, dir));

  // ลบ = เปิด dialog ยืนยันสไตล์ในแอป (ไม่ใช้ window.confirm) แล้วค่อยยิง action
  function deleteColumn(id: string) {
    const col = columns.find((c) => c._id === id);
    setPendingDelete({ id, name: col?.name ?? "คอลัมน์นี้" });
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const ok = await runColumnAction(() =>
      deleteColumnAction(projectKey, pendingDelete.id),
    );
    if (ok) setPendingDelete(null);
  }

  // สร้าง props จัดการคอลัมน์ให้หัวคอลัมน์ (undefined ถ้าไม่มีสิทธิ์)
  function columnManage(id: string, index: number): ColumnManage | undefined {
    if (!canManageColumns) return undefined;
    return {
      isFirst: index === 0,
      isLast: index === columns.length - 1,
      busy: colBusy,
      onRename: (name) => renameColumn(id, name),
      onMove: (dir) => moveColumn(id, dir),
      onDelete: () => deleteColumn(id),
    };
  }

  // ── filter state (C-filter) — กรองการ์ดฝั่ง client จากที่โหลดมาแล้ว ──
  const [text, setText] = useState("");
  const [fAssignee, setFAssignee] = useState<Set<string>>(new Set());
  const [fType, setFType] = useState<Set<string>>(new Set());
  const [fLabel, setFLabel] = useState<Set<string>>(new Set());
  const [fPriority, setFPriority] = useState<Set<string>>(new Set());

  const allCards = useMemo(() => columns.flatMap((c) => c.cards), [columns]);

  // ตัวเลือกกรอง — เอาเฉพาะค่าที่ปรากฏบนบอร์ดจริง
  const assigneeOptions = useMemo<FilterOption[]>(() => {
    const ids = new Set<string>();
    let hasUnassigned = false;
    for (const c of allCards) {
      if (c.assigneeId) ids.add(c.assigneeId);
      else hasUnassigned = true;
    }
    const opts: FilterOption[] = [...ids].map((id) => ({
      value: id,
      label: memberNames[id] ?? id,
      image: memberImages[id],
    }));
    opts.sort((a, b) => a.label.localeCompare(b.label));
    if (hasUnassigned)
      opts.push({ value: UNASSIGNED, label: "ไม่มีผู้รับผิดชอบ" });
    return opts;
  }, [allCards, memberNames, memberImages]);

  const typeOptions = useMemo<FilterOption[]>(() => {
    const ids = new Set(allCards.map((c) => c.typeId));
    return [...ids].map((id) => ({
      value: id,
      label: typeNames[id] ?? id,
      icon: typeIcons[id],
    }));
  }, [allCards, typeIcons, typeNames]);

  const labelOptions = useMemo<FilterOption[]>(() => {
    const labels = new Set<string>();
    for (const c of allCards) for (const l of c.labels) labels.add(l);
    return [...labels]
      .sort((a, b) => a.localeCompare(b))
      .map((l) => ({ value: l, label: l }));
  }, [allCards]);

  const priorityOptions = useMemo<FilterOption[]>(() => {
    const present = new Set(allCards.map((c) => c.priority));
    return PRIORITY_ORDER.filter((p) => present.has(p)).map((p) => ({
      value: p,
      label: p,
    }));
  }, [allCards]);

  const activeCount =
    fAssignee.size + fType.size + fLabel.size + fPriority.size;
  const hasFilter = activeCount > 0 || text.trim().length > 0;

  function matches(card: BoardCard): boolean {
    const q = text.trim().toLowerCase();
    if (
      q &&
      !card.summary.toLowerCase().includes(q) &&
      !card.key.toLowerCase().includes(q)
    ) {
      return false;
    }
    if (fAssignee.size > 0) {
      const key = card.assigneeId ?? UNASSIGNED;
      if (!fAssignee.has(key)) return false;
    }
    if (fType.size > 0 && !fType.has(card.typeId)) return false;
    if (fPriority.size > 0 && !fPriority.has(card.priority)) return false;
    if (fLabel.size > 0 && !card.labels.some((l) => fLabel.has(l))) {
      return false;
    }
    return true;
  }

  const filteredColumns = useMemo(
    () => columns.map((c) => ({ ...c, cards: c.cards.filter(matches) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [columns, text, fAssignee, fType, fLabel, fPriority],
  );

  // แถว swimlane — เอาเฉพาะกลุ่มที่มีการ์ดจริงบนบอร์ด (หลังกรอง)
  const lanes = useMemo<Lane[]>(() => {
    if (swimlane === "none") return [];
    const cards = filteredColumns.flatMap((c) => c.cards);
    if (swimlane === "priority") {
      const present = new Set(cards.map((c) => c.priority));
      return PRIORITY_ORDER.filter((p) => present.has(p)).map((p) => ({
        key: p,
        label: p,
      }));
    }
    if (swimlane === "type") {
      const ids = new Set(cards.map((c) => c.typeId));
      return [...ids].map((id) => ({
        key: id,
        label: typeNames[id] ?? id,
        icon: typeIcons[id],
      }));
    }
    // assignee
    const ids = new Set<string>();
    let hasUnassigned = false;
    for (const c of cards) {
      if (c.assigneeId) ids.add(c.assigneeId);
      else hasUnassigned = true;
    }
    const list: Lane[] = [...ids].map((id) => ({
      key: id,
      label: memberNames[id] ?? id,
      avatarId: id,
      avatarImage: memberImages[id],
    }));
    list.sort((a, b) => a.label.localeCompare(b.label));
    if (hasUnassigned)
      list.push({ key: UNASSIGNED, label: "ไม่มีผู้รับผิดชอบ" });
    return list;
  }, [
    swimlane,
    filteredColumns,
    typeNames,
    typeIcons,
    memberNames,
    memberImages,
  ]);

  function toggle(
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    value: string,
  ) {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  }

  function clearFilters() {
    setText("");
    setFAssignee(new Set());
    setFType(new Set());
    setFLabel(new Set());
    setFPriority(new Set());
  }

  // เงื่อนไขปัจจุบัน → ใช้ตอนบันทึกเป็น saved filter
  const currentCriteria: BoardFilterCriteria = {
    text: text.trim(),
    assignee: [...fAssignee],
    type: [...fType],
    label: [...fLabel],
    priority: [...fPriority],
  };

  // ใช้ saved filter → เซ็ต state ทั้งหมดตามที่บันทึกไว้
  function applyCriteria(c: BoardFilterCriteria) {
    setText(c.text);
    setFAssignee(new Set(c.assignee));
    setFType(new Set(c.type));
    setFLabel(new Set(c.label));
    setFPriority(new Set(c.priority));
  }

  // ── bulk edit: apply changes กับทุกงานที่เลือก (optimistic + revert on fail) ──
  async function applyBulk(changes: BulkChanges) {
    if (bulkBusy || selectedIds.size === 0) return;
    const keys = allCards
      .filter((c) => selectedIds.has(c._id))
      .map((c) => c.key);
    if (keys.length === 0) return;

    const snapshot = columns;
    setError(null);
    setBulkBusy(true);
    setColumns((cols) =>
      cols.map((col) => ({
        ...col,
        cards: col.cards.map((card) =>
          selectedIds.has(card._id) ? applyChangeToCard(card, changes) : card,
        ),
      })),
    );

    try {
      const res = await fetch(`/api/projects/${projectKey}/issues/bulk`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issueKeys: keys, changes }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => null);
        throw new Error(b?.error?.message ?? "แก้ไขหลายงานไม่สำเร็จ");
      }
      const { patches } = (await res.json()) as { patches: BulkPatch[] };
      const byKey = new Map(patches.map((p) => [p.key, p]));
      // sync ค่าจริง + version จาก server (กัน optimistic-lock ตอนลากครั้งถัดไป)
      setColumns((cols) =>
        cols.map((col) => ({
          ...col,
          cards: col.cards.map((card) => {
            const p = byKey.get(card.key);
            return p
              ? {
                  ...card,
                  assigneeId: p.assigneeId,
                  priority: p.priority,
                  labels: p.labels,
                  version: p.version,
                }
              : card;
          }),
        })),
      );
    } catch (err) {
      setColumns(snapshot);
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    } finally {
      setBulkBusy(false);
    }
  }
  // ── global keydown: แป้นพิมพ์ลัด ── ไม่ยิงระหว่างพิมพ์ในช่อง input/textarea (ยกเว้น Esc)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const typing =
        !!el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          el.isContentEditable);

      if (e.key === "Escape") {
        if (showHelp) setShowHelp(false);
        else if (typing) el?.blur();
        else if (selectedIds.size > 0) clearSelection();
        else if (hasFilter) clearFilters();
        return;
      }

      if (typing) return; // คีย์อื่นไม่ทำงานระหว่างพิมพ์

      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (e.key === "?") {
        e.preventDefault();
        setShowHelp((v) => !v);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showHelp, selectedIds, hasFilter]);

  // เปิด drag หลัง mount เท่านั้น — กัน hydration mismatch จาก aria ของ @dnd-kit (SSR)
  // (ตั้งใจ set state ใน effect เพื่อแยก server/client render — ปิด rule เฉพาะจุด)
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);
  const dndEnabled = canTransition && mounted;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  function findCardColumn(cols: BoardColumn[], cardId: string) {
    return cols.find((c) => c.cards.some((x) => x._id === cardId));
  }

  // quick-add: สร้าง issue → ถ้าคอลัมน์ไม่ใช่สถานะเริ่มต้น ก็ transition ไปสถานะคอลัมน์นั้น
  async function createInColumn(
    column: BoardColumn,
    summary: string,
  ): Promise<boolean> {
    if (!defaultTypeId) {
      setError("โปรเจกต์นี้ยังไม่มีชนิดงาน");
      return false;
    }
    setError(null);
    try {
      const res = await fetch("/api/issues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectKey, typeId: defaultTypeId, summary }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? "สร้างการ์ดไม่สำเร็จ");
      }
      let { issue } = await res.json();

      const targetStatus = column.statusIds[0];
      if (targetStatus && issue.statusId !== targetStatus) {
        const tRes = await fetch(`/api/issues/${issue.key}/transitions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            toStatusId: targetStatus,
            expectedVersion: issue.version,
          }),
        });
        if (tRes.ok) {
          const t = await tRes.json();
          issue = {
            ...issue,
            statusId: t.issue.statusId,
            statusCategory: t.issue.statusCategory,
            version: t.issue.version,
          };
        }
      }

      const newCard: BoardCard = {
        _id: issue._id,
        key: issue.key,
        summary: issue.summary,
        typeId: issue.typeId,
        statusId: issue.statusId,
        statusCategory: issue.statusCategory ?? "",
        priority: issue.priority,
        assigneeId: issue.assigneeId ?? null,
        storyPoints: issue.storyPoints ?? null,
        labels: issue.labels ?? [],
        rank: issue.rank ?? "",
        version: issue.version,
      };
      setColumns((cols) =>
        cols.map((c) =>
          c._id === column._id ? { ...c, cards: [...c.cards, newCard] } : c,
        ),
      );
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
      return false;
    }
  }

  // แก้หัวข้อจากในการ์ด — optimistic แล้ว sync version จาก server (BR-011 optimistic lock)
  async function renameCard(
    card: BoardCard,
    summary: string,
  ): Promise<boolean> {
    const text = summary.trim();
    if (!text || text === card.summary) return true;

    const snapshot = columns;
    setError(null);
    setColumns((cols) =>
      cols.map((c) => ({
        ...c,
        cards: c.cards.map((x) =>
          x._id === card._id ? { ...x, summary: text } : x,
        ),
      })),
    );

    try {
      const res = await fetch(`/api/issues/${card.key}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary: text, version: card.version }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => null);
        throw new Error(b?.error?.message ?? "แก้หัวข้อไม่สำเร็จ");
      }
      const { issue } = await res.json();
      setColumns((cols) =>
        cols.map((c) => ({
          ...c,
          cards: c.cards.map((x) =>
            x._id === card._id
              ? {
                  ...x,
                  summary: issue.summary ?? text,
                  version: issue.version ?? x.version,
                }
              : x,
          ),
        })),
      );
      return true;
    } catch (err) {
      setColumns(snapshot);
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
      return false;
    }
  }

  // จำต้นทาง + snapshot ตอนเริ่มลาก (onDragOver ย้ายการ์ดข้ามคอลัมน์ระหว่างลากได้)
  const dragOriginRef = useRef<{ columnId: string } | null>(null);
  const dragSnapshotRef = useRef<BoardColumn[] | null>(null);

  function onDragStart(e: DragStartEvent) {
    const card = (e.active.data.current?.card as BoardCard) ?? null;
    setActiveCard(card);
    const col = findCardColumn(columns, String(e.active.id));
    dragOriginRef.current = col ? { columnId: col._id } : null;
    dragSnapshotRef.current = columns;
  }

  // ระหว่างลาก (โหมดปกติ): ย้ายการ์ดเข้าคอลัมน์ปลายทางทันที เพื่อให้เห็น "ช่องว่าง" ตำแหน่งที่จะวาง
  function onDragOver(e: DragOverEvent) {
    if (swimlane !== "none") return; // swimlane ใช้ path เดิม (จัดการตอน dragEnd)
    const { active, over } = e;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    setColumns((cols) => {
      const fromCol = cols.find((c) => c.cards.some((x) => x._id === activeId));
      if (!fromCol) return cols;
      const overIsColumn = over.data.current?.type === "column";
      const toCol = overIsColumn
        ? cols.find(
            (c) => c._id === (over.data.current?.column as BoardColumn)._id,
          )
        : cols.find((c) => c.cards.some((x) => x._id === overId));
      if (!toCol || toCol._id === fromCol._id) return cols;

      const card = fromCol.cards.find((x) => x._id === activeId)!;
      const toStatusId = toCol.statusIds[0] ?? card.statusId;
      let idx = toCol.cards.findIndex((x) => x._id === overId);
      if (idx === -1) idx = toCol.cards.length; // ปล่อยบนพื้นที่ว่าง → ต่อท้าย
      return cols.map((c) => {
        if (c._id === fromCol._id) {
          return { ...c, cards: c.cards.filter((x) => x._id !== activeId) };
        }
        if (c._id === toCol._id) {
          const next = [...c.cards];
          next.splice(idx, 0, { ...card, statusId: toStatusId });
          return { ...c, cards: next };
        }
        return c;
      });
    });
  }

  /** ยิง API + sync ค่าที่ server คืน; ล้มเหลว → revert เป็น snapshot ก่อนลาก */
  async function persistCardMove(
    card: BoardCard,
    body: Record<string, unknown>,
    endpoint: "transitions" | "rank",
    snapshot: BoardColumn[],
  ) {
    setError(null);
    try {
      const res = await fetch(`/api/issues/${card.key}/${endpoint}`, {
        method: endpoint === "transitions" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => null);
        throw new Error(b?.error?.message ?? "ย้ายการ์ดไม่สำเร็จ กรุณาลองใหม่");
      }
      const { issue } = await res.json();
      setColumns((cols) =>
        cols.map((c) => ({
          ...c,
          cards: c.cards.map((x) =>
            x._id === card._id
              ? {
                  ...x,
                  rank: issue.rank ?? x.rank,
                  version: issue.version ?? x.version,
                  statusId: issue.statusId ?? x.statusId,
                }
              : x,
          ),
        })),
      );
    } catch (err) {
      setColumns(snapshot);
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    }
  }

  async function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    setActiveCard(null);
    const origin = dragOriginRef.current;
    const snapshot = dragSnapshotRef.current ?? columns;
    dragOriginRef.current = null;
    dragSnapshotRef.current = null;

    const activeId = String(active.id);
    // ปล่อยนอกเป้า → revert การย้ายชั่วคราวจาก onDragOver
    if (!over) {
      setColumns(snapshot);
      return;
    }

    // ── โหมด swimlane: ลากข้ามคอลัมน์เปลี่ยนสถานะ (ไม่จัดลำดับในคอลัมน์) ──
    if (swimlane !== "none") {
      const overCol = over.data.current?.column as BoardColumn | undefined;
      const fromCol = findCardColumn(snapshot, activeId);
      const toCol = overCol
        ? snapshot.find((c) => c._id === overCol._id)
        : undefined;
      if (!fromCol || !toCol || fromCol._id === toCol._id) return;
      const card = fromCol.cards.find((c) => c._id === activeId)!;
      const toStatusId = toCol.statusIds[0];
      if (!toStatusId) return;
      setColumns((cols) =>
        cols.map((c) => {
          if (c._id === fromCol._id) {
            return { ...c, cards: c.cards.filter((x) => x._id !== activeId) };
          }
          if (c._id === toCol._id) {
            return {
              ...c,
              cards: [...c.cards, { ...card, statusId: toStatusId }],
            };
          }
          return c;
        }),
      );
      await persistCardMove(
        card,
        { toStatusId, expectedVersion: card.version },
        "transitions",
        snapshot,
      );
      return;
    }

    // ── โหมดปกติ (sortable): จัดลำดับในคอลัมน์ปลายทางให้ตรงตำแหน่งที่ปล่อย ──
    const overId = String(over.id);
    let finalColumns = columns;
    const col = findCardColumn(columns, activeId);
    if (col) {
      const oldIndex = col.cards.findIndex((c) => c._id === activeId);
      let newIndex = col.cards.findIndex((c) => c._id === overId);
      if (newIndex === -1) newIndex = col.cards.length - 1;
      if (newIndex >= 0 && newIndex !== oldIndex) {
        const reordered = arrayMove(col.cards, oldIndex, newIndex);
        finalColumns = columns.map((c) =>
          c._id === col._id ? { ...c, cards: reordered } : c,
        );
        setColumns(finalColumns);
      }
    }

    const finalCol = findCardColumn(finalColumns, activeId);
    if (!finalCol || !origin) return;
    const idx = finalCol.cards.findIndex((c) => c._id === activeId);
    const card = finalCol.cards[idx];
    const prevRank = finalCol.cards[idx - 1]?.rank ?? null;
    const nextRank = finalCol.cards[idx + 1]?.rank ?? null;
    const crossColumn = finalCol._id !== origin.columnId;

    // ปล่อยที่เดิม (คอลัมน์เดิม + เพื่อนบ้านเดิม) → ไม่ต้องยิง
    if (!crossColumn) {
      const originCol = snapshot.find((c) => c._id === origin.columnId);
      const oIdx = originCol?.cards.findIndex((c) => c._id === activeId) ?? -1;
      const oPrev = originCol?.cards[oIdx - 1]?.rank ?? null;
      const oNext = originCol?.cards[oIdx + 1]?.rank ?? null;
      if (oPrev === prevRank && oNext === nextRank) return;
    }

    if (crossColumn) {
      const toStatusId = finalCol.statusIds[0];
      await persistCardMove(
        card,
        { toStatusId, expectedVersion: card.version, prevRank, nextRank },
        "transitions",
        snapshot,
      );
    } else {
      await persistCardMove(card, { prevRank, nextRank }, "rank", snapshot);
    }
  }

  // ปิด sprint ที่ active → งานค้างกลับ backlog แล้ว refresh (บอร์ดจะว่างจนเริ่ม sprint ใหม่)
  async function completeSprintNow() {
    if (!activeSprint || completingSprint) return;
    setCompletingSprint(true);
    setError(null);
    try {
      const res = await fetch(`/api/sprints/${activeSprint._id}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moveUnfinishedTo: "backlog" }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => null);
        throw new Error(b?.error?.message ?? "ปิด Sprint ไม่สำเร็จ");
      }
      setConfirmComplete(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    } finally {
      setCompletingSprint(false);
    }
  }

  const scrumNoSprint = boardType === "scrum" && !activeSprint;

  // เวลาปัจจุบันเก็บครั้งเดียวหลัง mount (เลี่ยง Date.now ตอน render + hydration mismatch)
  const [nowMs, setNowMs] = useState<number | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNowMs(Date.now());
  }, []);
  const sprintDaysLabel = sprintDaysRemainingLabel(
    nowMs,
    activeSprint?.endDate ?? null,
  );

  return (
    <div className="flex flex-col gap-3">
      {error && (
        <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {/* ── หัว Sprint (บอร์ด scrum ที่มี sprint กำลังทำ) ── */}
      {boardType === "scrum" && activeSprint && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-accent/30 bg-accent-soft px-4 py-2.5">
          <span className="flex h-6 items-center rounded-full bg-green-500/15 px-2 text-xs font-medium text-green-600 dark:text-green-400">
            ● กำลังทำ
          </span>
          <div className="flex flex-col">
            <span className="text-sm font-semibold">{activeSprint.name}</span>
            {activeSprint.goal && (
              <span className="text-xs text-muted">🎯 {activeSprint.goal}</span>
            )}
          </div>
          {sprintDaysLabel && (
            <span className="rounded-full bg-background px-2.5 py-1 text-xs font-medium text-muted">
              ⏳ {sprintDaysLabel}
            </span>
          )}
          <Link
            href={`/projects/${projectKey}/backlog`}
            className="text-xs text-accent hover:underline"
          >
            จัดการ Backlog →
          </Link>
          {canManageSprint && (
            <button
              type="button"
              onClick={() => setConfirmComplete(true)}
              className="ml-auto rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium transition-colors hover:bg-surface-hover"
            >
              ปิด Sprint
            </button>
          )}
        </div>
      )}

      {/* ── บอร์ด scrum ที่ยังไม่เริ่ม sprint → พาไปเริ่มที่ Backlog ── */}
      {scrumNoSprint && (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-surface px-6 py-16 text-center">
          <span className="text-4xl">🏃</span>
          <h2 className="text-base font-semibold">
            ยังไม่มี Sprint ที่กำลังทำ
          </h2>
          <p className="max-w-sm text-sm text-muted">
            บอร์ด Scrum จะแสดงเฉพาะงานใน sprint ที่เริ่มแล้ว — ไปที่ Backlog
            เพื่อวางแผนงานลง sprint แล้วกด &ldquo;เริ่ม Sprint&rdquo;
          </p>
          <Link
            href={`/projects/${projectKey}/backlog`}
            className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            ไปที่ Backlog
          </Link>
        </div>
      )}

      {!scrumNoSprint && (
        <>
          {/* ── แถบกรอง (C-filter) ── */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m21 21-4.3-4.3" strokeLinecap="round" />
              </svg>
              <input
                ref={searchRef}
                type="search"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="กรองการ์ดในบอร์ด… (กด /)"
                aria-label="กรองการ์ดในบอร์ด"
                className="w-56 rounded-md border border-border bg-background py-1.5 pl-8 pr-3 text-sm outline-none transition-colors focus:border-accent"
              />
            </div>

            {assigneeOptions.length > 0 && (
              <div className="flex items-center gap-1">
                {assigneeOptions.map((o) => {
                  const on = fAssignee.has(o.value);
                  return (
                    <button
                      key={o.value}
                      type="button"
                      title={o.label}
                      aria-pressed={on}
                      onClick={() => toggle(setFAssignee, o.value)}
                      className={`rounded-full transition-all ${
                        on
                          ? "ring-2 ring-accent ring-offset-1 ring-offset-background"
                          : "opacity-80 hover:opacity-100"
                      }`}
                    >
                      {o.value === UNASSIGNED ? (
                        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-muted text-[10px] text-muted">
                          ?
                        </span>
                      ) : (
                        <Avatar id={o.value} name={o.label} image={o.image} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <FilterDropdown
              label="ประเภท"
              options={typeOptions}
              selected={fType}
              onToggle={(v) => toggle(setFType, v)}
            />
            <FilterDropdown
              label="ป้าย"
              options={labelOptions}
              selected={fLabel}
              onToggle={(v) => toggle(setFLabel, v)}
            />
            <FilterDropdown
              label="ความสำคัญ"
              options={priorityOptions}
              selected={fPriority}
              onToggle={(v) => toggle(setFPriority, v)}
            />

            {hasFilter && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-md px-2.5 py-1.5 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-foreground"
              >
                ล้างตัวกรอง
              </button>
            )}

            <div className="ml-auto flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-muted">
                แบ่งแถว
                <select
                  value={swimlane}
                  onChange={(e) =>
                    changeSwimlane(e.target.value as SwimlaneKey)
                  }
                  aria-label="แบ่งแถวการ์ด (swimlane)"
                  className="rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground outline-none transition-colors focus:border-accent"
                >
                  <option value="none">ไม่มี</option>
                  <option value="assignee">ผู้รับผิดชอบ</option>
                  <option value="priority">ความสำคัญ</option>
                  <option value="type">ประเภทงาน</option>
                </select>
              </label>
              <SavedFilters
                projectKey={projectKey}
                initial={savedFilters}
                current={currentCriteria}
                hasActiveFilter={hasFilter}
                onApply={applyCriteria}
              />
              <button
                type="button"
                onClick={() => setShowHelp(true)}
                title="แป้นพิมพ์ลัด (?)"
                aria-label="แป้นพิมพ์ลัด"
                className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-sm font-semibold text-muted transition-colors hover:bg-surface-hover hover:text-foreground"
              >
                ?
              </button>
            </div>
          </div>

          {canCreateIssue && selectedIds.size > 0 && (
            <BulkActionBar
              count={selectedIds.size}
              members={members}
              busy={bulkBusy}
              onApply={applyBulk}
              onClear={clearSelection}
            />
          )}

          <DndContext
            id="peng-board-dnd"
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={onDragStart}
            onDragOver={onDragOver}
            onDragEnd={onDragEnd}
          >
            {swimlane === "none" ? (
              <div className="flex gap-4 overflow-x-auto pb-4">
                {filteredColumns.map((col, i) => (
                  <Column
                    key={col._id}
                    column={col}
                    wipLimit={col.wipLimit ?? undefined}
                    onSetLimit={(l) => setWipLimit(col._id, l)}
                    typeIcons={typeIcons}
                    memberNames={memberNames}
                    memberImages={memberImages}
                    canTransition={dndEnabled}
                    canCreateIssue={canCreateIssue}
                    projectKey={projectKey}
                    onCreate={createInColumn}
                    selectable={canCreateIssue}
                    selectedIds={selectedIds}
                    onToggleSelect={toggleSelect}
                    onRenameCard={canCreateIssue ? renameCard : undefined}
                    manage={columnManage(col._id, i)}
                  />
                ))}
                {canManageColumns && (
                  <AddColumn busy={colBusy} onAdd={addColumn} />
                )}
              </div>
            ) : (
              <div className="overflow-x-auto pb-4">
                {/* แถวหัวคอลัมน์ (ชื่อ + WIP รวมทั้งคอลัมน์) */}
                <div className="flex w-max gap-4">
                  {filteredColumns.map((col, i) => (
                    <div key={col._id} className="w-72 shrink-0">
                      <ColumnHeader
                        name={col.name}
                        count={col.cards.length}
                        limit={col.wipLimit ?? undefined}
                        onSetLimit={(l) => setWipLimit(col._id, l)}
                        manage={columnManage(col._id, i)}
                      />
                    </div>
                  ))}
                  {canManageColumns && (
                    <AddColumn busy={colBusy} onAdd={addColumn} />
                  )}
                </div>

                {/* แต่ละแถว swimlane */}
                <div className="mt-2 flex flex-col gap-3">
                  {lanes.map((lane) => {
                    const collapsed = collapsedLanes.has(lane.key);
                    const laneCount = filteredColumns.reduce(
                      (n, col) =>
                        n +
                        col.cards.filter((c) => laneKeyOf(c) === lane.key)
                          .length,
                      0,
                    );
                    return (
                      <div key={lane.key} className="flex w-max flex-col gap-2">
                        <LaneHeader
                          lane={lane}
                          count={laneCount}
                          collapsed={collapsed}
                          onToggle={() => toggleLane(lane.key)}
                        />
                        {!collapsed && (
                          <div className="flex gap-4">
                            {filteredColumns.map((col) => {
                              const laneCards = col.cards.filter(
                                (c) => laneKeyOf(c) === lane.key,
                              );
                              const limit = col.wipLimit ?? undefined;
                              const overLimit =
                                limit != null && col.cards.length > limit;
                              return (
                                <div
                                  key={col._id}
                                  className="flex w-72 shrink-0"
                                >
                                  <ColumnBody
                                    droppableId={`${col._id}::${lane.key}`}
                                    column={col}
                                    cards={laneCards}
                                    overLimit={overLimit}
                                    variant="draggable"
                                    typeIcons={typeIcons}
                                    memberNames={memberNames}
                                    memberImages={memberImages}
                                    canTransition={dndEnabled}
                                    projectKey={projectKey}
                                    selectable={canCreateIssue}
                                    selectedIds={selectedIds}
                                    onToggleSelect={toggleSelect}
                                    onRenameCard={
                                      canCreateIssue ? renameCard : undefined
                                    }
                                  />
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {lanes.length === 0 && (
                    <p className="py-6 text-center text-sm text-muted">
                      ไม่มีการ์ดให้แสดง
                    </p>
                  )}
                </div>
              </div>
            )}
            <DragOverlay dropAnimation={{ duration: 180, easing: "ease" }}>
              {activeCard ? (
                <div
                  className={`${cardShellClass(false, false)} rotate-3 cursor-grabbing shadow-xl ring-1 ring-accent/40`}
                >
                  <CardBody
                    card={activeCard}
                    icon={typeIcons[activeCard.typeId]}
                    assigneeId={activeCard.assigneeId}
                    assigneeName={
                      activeCard.assigneeId
                        ? memberNames[activeCard.assigneeId]
                        : undefined
                    }
                    assigneeImage={
                      activeCard.assigneeId
                        ? memberImages[activeCard.assigneeId]
                        : undefined
                    }
                    projectKey={projectKey}
                  />
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </>
      )}

      {showHelp && <KeyboardHelp onClose={() => setShowHelp(false)} />}

      {confirmComplete && activeSprint && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="ยืนยันการปิด Sprint"
          onClick={() => !completingSprint && setConfirmComplete(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-border bg-background p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-sm font-semibold">ปิด Sprint</h2>
            <p className="mt-2 text-sm text-muted">
              ปิด{" "}
              <span className="font-medium text-foreground">
                “{activeSprint.name}”
              </span>{" "}
              ใช่ไหม? งานที่ยังไม่เสร็จจะถูกย้ายกลับไป Backlog
              และบอร์ดจะว่างจนกว่าจะเริ่ม sprint ใหม่
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={completingSprint}
                onClick={() => setConfirmComplete(false)}
                className="rounded-md px-3 py-1.5 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-foreground disabled:opacity-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={completingSprint}
                onClick={() => void completeSprintNow()}
                className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background transition-colors hover:opacity-90 disabled:opacity-50"
              >
                {completingSprint ? "กำลังปิด…" : "ปิด Sprint"}
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="ยืนยันการลบคอลัมน์"
          onClick={() => !colBusy && setPendingDelete(null)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-border bg-background p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-sm font-semibold">ลบคอลัมน์</h2>
            <p className="mt-2 text-sm text-muted">
              ต้องการลบคอลัมน์{" "}
              <span className="font-medium text-foreground">
                “{pendingDelete.name}”
              </span>{" "}
              ใช่ไหม? สถานะนี้จะถูกลบออกจาก workflow ด้วย
              (คอลัมน์ที่มีการ์ดอยู่จะลบไม่ได้)
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={colBusy}
                onClick={() => setPendingDelete(null)}
                className="rounded-md px-3 py-1.5 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-foreground disabled:opacity-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={colBusy}
                onClick={() => void confirmDelete()}
                className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
              >
                {colBusy ? "กำลังลบ…" : "ลบคอลัมน์"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

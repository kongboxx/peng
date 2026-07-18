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
  type DragStartEvent,
  type DragEndEvent,
} from "@dnd-kit/core";

import { SavedFilters } from "./SavedFilters";
import { BulkActionBar, type BulkChanges } from "./BulkActionBar";
import { Avatar } from "@/components/ui/Avatar";
import { type StatusCategory } from "@/lib/constants";
import {
  addColumnAction,
  renameColumnAction,
  deleteColumnAction,
  moveColumnAction,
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
  version: number;
}

export interface BoardColumn {
  _id: string;
  name: string;
  statusIds: string[];
  order: number;
  cards: BoardCard[];
}

interface Props {
  projectKey: string;
  columns: BoardColumn[];
  typeIcons: Record<string, string>;
  typeNames: Record<string, string>;
  memberNames: Record<string, string>;
  memberImages: Record<string, string | null>;
  canTransition: boolean;
  canCreateIssue: boolean;
  canManageColumns: boolean;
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

// ── swimlane (แบ่งแถวสไตล์ Jira) + WIP limit ── เก็บใน localStorage ต่อโปรเจกต์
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
const wipStoreKey = (projectKey: string) => `peng:board:${projectKey}:wip`;

function loadSwimlane(projectKey: string): SwimlaneKey {
  if (typeof window === "undefined") return "none";
  const v = window.localStorage.getItem(swimlaneStoreKey(projectKey));
  return v === "assignee" || v === "priority" || v === "type" ? v : "none";
}

function loadWip(projectKey: string): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(wipStoreKey(projectKey));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "number" && Number.isFinite(v) && v > 0) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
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
        <div className="absolute z-20 mt-1 max-h-72 w-52 overflow-y-auto rounded-lg border border-border bg-background py-1 shadow-lg">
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

function Card({
  card,
  icon,
  assigneeId,
  assigneeName,
  assigneeImage,
  draggable,
  projectKey,
  selectable = false,
  selected = false,
  onToggleSelect,
}: {
  card: BoardCard;
  icon?: string;
  assigneeId?: string | null;
  assigneeName?: string;
  assigneeImage?: string | null;
  draggable: boolean;
  projectKey: string;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
}) {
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
      className={`group relative flex flex-col gap-2 rounded-lg border bg-background p-3 shadow-sm transition-shadow hover:shadow-md ${
        selected ? "border-accent ring-1 ring-accent" : "border-border"
      } ${draggable ? "cursor-grab active:cursor-grabbing" : ""} ${
        isDragging ? "opacity-40" : ""
      }`}
      {...(draggable ? { ...listeners, ...attributes } : {})}
    >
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

      <p className="text-sm leading-snug">{card.summary}</p>

      <div className="flex items-center gap-2 text-xs text-muted">
        <span title="ประเภทงาน">{icon}</span>
        <Link
          href={`/projects/${projectKey}/issues/${card.key}`}
          className="font-mono hover:text-accent hover:underline"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {card.key}
        </Link>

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

/** badge นับการ์ด + ตั้งค่า WIP limit (คลิกเพื่อกำหนด/ล้าง) สไตล์ Jira */
function WipBadge({
  count,
  limit,
  onSet,
}: {
  count: number;
  limit?: number;
  onSet: (limit: number | null) => void;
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

  function openEditor() {
    setDraft(limit ? String(limit) : ""); // เริ่มค่าจากลิมิตปัจจุบันทุกครั้งที่เปิด
    setOpen((o) => !o);
  }

  const over = limit != null && count > limit;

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
        aria-label={`จำนวนการ์ด ${count}${limit != null ? ` จากลิมิต ${limit}` : ""}`}
        className={`rounded-full px-2 text-xs font-medium transition-colors ${
          over
            ? "bg-red-500 text-white"
            : "bg-surface-hover text-muted hover:text-foreground"
        }`}
      >
        {limit != null ? `${count}/${limit}` : count}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-44 rounded-lg border border-border bg-background p-2 shadow-lg">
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
        <div className="absolute right-0 z-30 mt-1 w-40 rounded-lg border border-border bg-background py-1 text-sm shadow-lg">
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
        <h3 className="truncate text-xs font-semibold uppercase tracking-wide text-muted">
          {name}
        </h3>
      )}
      <div className="flex shrink-0 items-center gap-1">
        <WipBadge count={count} limit={limit} onSet={onSetLimit} />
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

/** ตัวคอลัมน์ (droppable + การ์ด) — droppableId ต่างกันต่อ lane เพื่อไม่ชนกัน */
function ColumnBody({
  droppableId,
  column,
  cards,
  overLimit,
  typeIcons,
  memberNames,
  memberImages,
  canTransition,
  projectKey,
  selectable,
  selectedIds,
  onToggleSelect,
  quickAdd,
}: {
  droppableId: string;
  column: BoardColumn;
  cards: BoardCard[];
  overLimit: boolean;
  typeIcons: Record<string, string>;
  memberNames: Record<string, string>;
  memberImages: Record<string, string | null>;
  canTransition: boolean;
  projectKey: string;
  selectable: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  quickAdd?: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: droppableId,
    data: { column },
  });

  return (
    <div
      ref={setNodeRef}
      data-testid="board-column"
      data-name={column.name}
      className={`flex min-h-24 flex-col gap-2 rounded-lg border p-2 transition-colors ${
        isOver
          ? "border-accent bg-accent-soft"
          : overLimit
            ? "border-red-500/50 bg-red-500/5"
            : "border-border bg-surface"
      }`}
    >
      {cards.map((c) => (
        <Card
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
        />
      ))}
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
        typeIcons={typeIcons}
        memberNames={memberNames}
        memberImages={memberImages}
        canTransition={canTransition}
        projectKey={projectKey}
        selectable={selectable}
        selectedIds={selectedIds}
        onToggleSelect={onToggleSelect}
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

export default function BoardClient({
  projectKey,
  columns: initialColumns,
  typeIcons,
  typeNames,
  memberNames,
  memberImages,
  canTransition,
  canCreateIssue,
  canManageColumns,
  defaultTypeId,
  savedFilters,
}: Props) {
  const router = useRouter();
  const [columns, setColumns] = useState<BoardColumn[]>(initialColumns);
  const [activeCard, setActiveCard] = useState<BoardCard | null>(null);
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

  // ── swimlane + WIP limit (เก็บใน localStorage) ──
  const [swimlane, setSwimlane] = useState<SwimlaneKey>("none");
  const [wip, setWip] = useState<Record<string, number>>({});
  const [collapsedLanes, setCollapsedLanes] = useState<Set<string>>(new Set());

  // โหลดค่าที่บันทึกไว้หลัง mount (กัน hydration mismatch — server ไม่รู้จัก localStorage)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSwimlane(loadSwimlane(projectKey));
    setWip(loadWip(projectKey));
  }, [projectKey]);

  function changeSwimlane(v: SwimlaneKey) {
    setSwimlane(v);
    setCollapsedLanes(new Set());
    if (typeof window !== "undefined") {
      window.localStorage.setItem(swimlaneStoreKey(projectKey), v);
    }
  }

  function setWipLimit(colId: string, limit: number | null) {
    const next = { ...wip };
    if (limit != null && limit > 0) next[colId] = limit;
    else delete next[colId];
    setWip(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        wipStoreKey(projectKey),
        JSON.stringify(next),
      );
    }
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

  function onDragStart(e: DragStartEvent) {
    setActiveCard((e.active.data.current?.card as BoardCard) ?? null);
  }

  async function onDragEnd(e: DragEndEvent) {
    setActiveCard(null);
    const { active, over } = e;
    if (!over) return;

    const cardId = String(active.id);
    const snapshot = columns;

    // droppable id อาจเป็น `${colId}::${laneKey}` ในโหมด swimlane → ใช้ column จาก data แทน
    const overCol = over.data.current?.column as BoardColumn | undefined;
    const fromCol = findCardColumn(snapshot, cardId);
    const toCol = overCol
      ? snapshot.find((c) => c._id === overCol._id)
      : undefined;
    if (!fromCol || !toCol || fromCol._id === toCol._id) return;

    const card = fromCol.cards.find((c) => c._id === cardId)!;
    const toStatusId = toCol.statusIds[0];
    if (!toStatusId) return;

    // optimistic move
    setError(null);
    setColumns((cols) =>
      cols.map((c) => {
        if (c._id === fromCol._id) {
          return { ...c, cards: c.cards.filter((x) => x._id !== cardId) };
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

    try {
      const res = await fetch(`/api/issues/${card.key}/transitions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toStatusId,
          expectedVersion: card.version,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(
          body?.error?.message ?? "ย้ายสถานะไม่สำเร็จ กรุณาลองใหม่",
        );
      }
      const { issue } = await res.json();
      // sync version + statusId ที่ server คืน (กัน optimistic-lock ครั้งถัดไป)
      setColumns((cols) =>
        cols.map((c) => ({
          ...c,
          cards: c.cards.map((x) =>
            x._id === cardId
              ? { ...x, version: issue.version, statusId: issue.statusId }
              : x,
          ),
        })),
      );
    } catch (err) {
      // revert
      setColumns(snapshot);
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {error && (
        <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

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
              onChange={(e) => changeSwimlane(e.target.value as SwimlaneKey)}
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
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      >
        {swimlane === "none" ? (
          <div className="flex gap-4 overflow-x-auto pb-4">
            {filteredColumns.map((col, i) => (
              <Column
                key={col._id}
                column={col}
                wipLimit={wip[col._id]}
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
                manage={columnManage(col._id, i)}
              />
            ))}
            {canManageColumns && <AddColumn busy={colBusy} onAdd={addColumn} />}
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
                    limit={wip[col._id]}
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
                    col.cards.filter((c) => laneKeyOf(c) === lane.key).length,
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
                          const limit = wip[col._id];
                          const overLimit =
                            limit != null && col.cards.length > limit;
                          return (
                            <div key={col._id} className="w-72 shrink-0">
                              <ColumnBody
                                droppableId={`${col._id}::${lane.key}`}
                                column={col}
                                cards={laneCards}
                                overLimit={overLimit}
                                typeIcons={typeIcons}
                                memberNames={memberNames}
                                memberImages={memberImages}
                                canTransition={dndEnabled}
                                projectKey={projectKey}
                                selectable={canCreateIssue}
                                selectedIds={selectedIds}
                                onToggleSelect={toggleSelect}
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
        <DragOverlay>
          {activeCard ? (
            <Card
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
              draggable={false}
              projectKey={projectKey}
            />
          ) : null}
        </DragOverlay>
      </DndContext>

      {showHelp && <KeyboardHelp onClose={() => setShowHelp(false)} />}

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

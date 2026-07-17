"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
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
  memberNames: Record<string, string>;
  canTransition: boolean;
  canCreateIssue: boolean;
  defaultTypeId: string;
}

const PRIORITY_COLOR: Record<string, string> = {
  Highest: "bg-red-500",
  High: "bg-orange-500",
  Medium: "bg-yellow-500",
  Low: "bg-sky-500",
  Lowest: "bg-slate-400",
};

// สีวนสำหรับ avatar / label — เลือกจาก hash ของสตริง ให้คงที่ต่อคน/ป้าย
const AVATAR_COLORS = [
  "bg-rose-500",
  "bg-orange-500",
  "bg-amber-500",
  "bg-emerald-600",
  "bg-teal-600",
  "bg-sky-600",
  "bg-indigo-600",
  "bg-violet-600",
  "bg-fuchsia-600",
];

function hashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function avatarColor(id: string): string {
  return AVATAR_COLORS[hashCode(id) % AVATAR_COLORS.length];
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function Avatar({ id, name }: { id: string; name: string }) {
  return (
    <span
      className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold text-white ${avatarColor(
        id,
      )}`}
      title={name}
    >
      {initials(name)}
    </span>
  );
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

function Card({
  card,
  icon,
  assigneeId,
  assigneeName,
  draggable,
  projectKey,
}: {
  card: BoardCard;
  icon?: string;
  assigneeId?: string | null;
  assigneeName?: string;
  draggable: boolean;
  projectKey: string;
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
      className={`flex flex-col gap-2 rounded-lg border border-border bg-background p-3 shadow-sm transition-shadow hover:shadow-md ${
        draggable ? "cursor-grab active:cursor-grabbing" : ""
      } ${isDragging ? "opacity-40" : ""}`}
      {...(draggable ? { ...listeners, ...attributes } : {})}
    >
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
            <Avatar id={assigneeId} name={assigneeName ?? assigneeId} />
          )}
        </span>
      </div>
    </div>
  );
}

function QuickAdd({
  onCreate,
}: {
  onCreate: (summary: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) ref.current?.focus();
  }, [open]);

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

function Column({
  column,
  typeIcons,
  memberNames,
  canTransition,
  canCreateIssue,
  projectKey,
  onCreate,
}: {
  column: BoardColumn;
  typeIcons: Record<string, string>;
  memberNames: Record<string, string>;
  canTransition: boolean;
  canCreateIssue: boolean;
  projectKey: string;
  onCreate: (column: BoardColumn, summary: string) => Promise<boolean>;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: column._id,
    data: { column },
  });

  return (
    <div className="flex w-72 shrink-0 flex-col gap-2">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
          {column.name}
        </h3>
        <span className="rounded-full bg-surface-hover px-2 text-xs text-muted">
          {column.cards.length}
        </span>
      </div>
      <div
        ref={setNodeRef}
        data-testid="board-column"
        data-name={column.name}
        className={`flex min-h-32 flex-col gap-2 rounded-lg border p-2 transition-colors ${
          isOver ? "border-accent bg-accent-soft" : "border-border bg-surface"
        }`}
      >
        {column.cards.map((c) => (
          <Card
            key={c._id}
            card={c}
            icon={typeIcons[c.typeId]}
            assigneeId={c.assigneeId}
            assigneeName={c.assigneeId ? memberNames[c.assigneeId] : undefined}
            draggable={canTransition}
            projectKey={projectKey}
          />
        ))}
        {column.cards.length === 0 && (
          <p className="px-1 py-3 text-center text-xs text-muted/70">ว่าง</p>
        )}
        {canCreateIssue && (
          <QuickAdd onCreate={(summary) => onCreate(column, summary)} />
        )}
      </div>
    </div>
  );
}

export default function BoardClient({
  projectKey,
  columns: initialColumns,
  typeIcons,
  memberNames,
  canTransition,
  canCreateIssue,
  defaultTypeId,
}: Props) {
  const [columns, setColumns] = useState<BoardColumn[]>(initialColumns);
  const [activeCard, setActiveCard] = useState<BoardCard | null>(null);
  const [error, setError] = useState<string | null>(null);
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
    const targetColId = String(over.id);
    const snapshot = columns;

    const fromCol = findCardColumn(snapshot, cardId);
    const toCol = snapshot.find((c) => c._id === targetColId);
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
      <DndContext
        id="peng-board-dnd"
        sensors={sensors}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      >
        <div className="flex gap-4 overflow-x-auto pb-4">
          {columns.map((col) => (
            <Column
              key={col._id}
              column={col}
              typeIcons={typeIcons}
              memberNames={memberNames}
              canTransition={dndEnabled}
              canCreateIssue={canCreateIssue}
              projectKey={projectKey}
              onCreate={createInColumn}
            />
          ))}
        </div>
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
              draggable={false}
              projectKey={projectKey}
            />
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

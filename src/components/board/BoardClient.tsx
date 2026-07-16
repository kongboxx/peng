"use client";

import { useEffect, useState } from "react";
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
  memberLabels: Record<string, string>;
  canTransition: boolean;
}

const PRIORITY_COLOR: Record<string, string> = {
  Highest: "bg-red-500",
  High: "bg-orange-500",
  Medium: "bg-yellow-500",
  Low: "bg-sky-500",
  Lowest: "bg-slate-400",
};

function Card({
  card,
  icon,
  assignee,
  draggable,
  projectKey,
}: {
  card: BoardCard;
  icon?: string;
  assignee?: string;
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
      className={`flex flex-col gap-2 rounded-md border border-foreground/10 bg-background p-3 shadow-sm ${
        draggable ? "cursor-grab active:cursor-grabbing" : ""
      } ${isDragging ? "opacity-40" : ""}`}
      {...(draggable ? { ...listeners, ...attributes } : {})}
    >
      <p className="text-sm leading-snug">{card.summary}</p>
      <div className="flex items-center gap-2 text-xs text-foreground/60">
        <span title="ประเภทงาน">{icon}</span>
        <Link
          href={`/projects/${projectKey}/issues/${card.key}`}
          className="font-mono hover:underline"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {card.key}
        </Link>
        <span
          className={`ml-auto inline-block h-2 w-2 rounded-full ${
            PRIORITY_COLOR[card.priority] ?? "bg-foreground/30"
          }`}
          title={`Priority: ${card.priority}`}
        />
        {assignee && (
          <span
            className="flex h-5 w-5 items-center justify-center rounded-full bg-foreground/10 text-[10px] font-medium uppercase"
            title={assignee}
          >
            {assignee.slice(0, 2)}
          </span>
        )}
      </div>
    </div>
  );
}

function Column({
  column,
  typeIcons,
  memberLabels,
  canTransition,
  projectKey,
}: {
  column: BoardColumn;
  typeIcons: Record<string, string>;
  memberLabels: Record<string, string>;
  canTransition: boolean;
  projectKey: string;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: column._id,
    data: { column },
  });

  return (
    <div className="flex w-72 shrink-0 flex-col gap-2">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-sm font-semibold text-foreground/70">
          {column.name}
        </h3>
        <span className="rounded-full bg-foreground/10 px-2 text-xs text-foreground/60">
          {column.cards.length}
        </span>
      </div>
      <div
        ref={setNodeRef}
        data-testid="board-column"
        data-name={column.name}
        className={`flex min-h-32 flex-col gap-2 rounded-lg border p-2 transition-colors ${
          isOver
            ? "border-foreground/40 bg-foreground/5"
            : "border-foreground/10 bg-foreground/[0.02]"
        }`}
      >
        {column.cards.map((c) => (
          <Card
            key={c._id}
            card={c}
            icon={typeIcons[c.typeId]}
            assignee={c.assigneeId ? memberLabels[c.assigneeId] : undefined}
            draggable={canTransition}
            projectKey={projectKey}
          />
        ))}
        {column.cards.length === 0 && (
          <p className="px-1 py-4 text-center text-xs text-foreground/40">
            ว่าง
          </p>
        )}
      </div>
    </div>
  );
}

export default function BoardClient({
  projectKey,
  columns: initialColumns,
  typeIcons,
  memberLabels,
  canTransition,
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
              memberLabels={memberLabels}
              canTransition={dndEnabled}
              projectKey={projectKey}
            />
          ))}
        </div>
        <DragOverlay>
          {activeCard ? (
            <Card
              card={activeCard}
              icon={typeIcons[activeCard.typeId]}
              draggable={false}
              projectKey={projectKey}
            />
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

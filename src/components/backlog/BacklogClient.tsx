"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { Modal } from "@/components/ui/Modal";

export interface BacklogCard {
  _id: string;
  key: string;
  summary: string;
  typeId: string;
  statusName: string;
  statusCategory: string;
  priority: string;
  storyPoints: number | null;
  assigneeId: string | null;
  sprintId: string | null;
  rank: string;
  version: number;
}

export interface SprintGroup {
  _id: string;
  name: string;
  goal: string | null;
  state: "FUTURE" | "ACTIVE" | "CLOSED";
  startDate: string | null;
  endDate: string | null;
  cards: BacklogCard[];
  points: number;
}

interface Props {
  projectKey: string;
  sprints: SprintGroup[];
  backlog: BacklogCard[];
  typeIcons: Record<string, string>;
  canRank: boolean;
  canManageSprint: boolean;
  nextSprintName: string;
}

const BACKLOG = "backlog";

/** ISO → "YYYY-MM-DD" สำหรับ <input type="date"> (อ่านเป็น UTC ให้ตรงกับที่เก็บ) */
function toDateInput(iso: string | null): string {
  return iso ? iso.slice(0, 10) : "";
}

const field =
  "w-full rounded-md border border-foreground/20 bg-background px-3 py-2 text-sm outline-none focus:border-foreground/40";
const label = "flex flex-col gap-1 text-xs font-medium text-foreground/70";

/**
 * ฟอร์มสร้าง/แก้ไข sprint — sprint ที่ไม่มีช่วงวันจะทำ burndown ไม่ได้
 * จึงให้กรอกวันตั้งแต่ตอนสร้าง
 */
function SprintFormModal({
  mode,
  initial,
  onClose,
  onSubmit,
}: {
  mode: "create" | "edit";
  initial: { name: string; goal: string; startDate: string; endDate: string };
  onClose: () => void;
  onSubmit: (values: {
    name: string;
    goal: string;
    startDate: string;
    endDate: string;
  }) => Promise<string | null>;
}) {
  const [name, setName] = useState(initial.name);
  const [goal, setGoal] = useState(initial.goal);
  const [startDate, setStartDate] = useState(initial.startDate);
  const [endDate, setEndDate] = useState(initial.endDate);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dateOrderBad = Boolean(startDate && endDate && endDate < startDate);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || dateOrderBad) return;
    setBusy(true);
    setError(null);
    const msg = await onSubmit({ name, goal, startDate, endDate });
    if (msg) {
      setError(msg);
      setBusy(false);
    } else {
      onClose();
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={mode === "create" ? "สร้าง Sprint" : "แก้ไข Sprint"}
      size="sm"
    >
      <form onSubmit={submit} className="flex flex-col gap-3">
        {error && (
          <p
            role="alert"
            className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400"
          >
            {error}
          </p>
        )}
        <label className={label}>
          ชื่อ Sprint
          <input
            autoFocus
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={field}
          />
        </label>
        <label className={label}>
          เป้าหมาย (ไม่บังคับ)
          <textarea
            rows={2}
            maxLength={500}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            className={`${field} resize-none`}
          />
        </label>
        <div className="flex gap-3">
          <label className={`${label} flex-1`}>
            วันเริ่ม
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={field}
            />
          </label>
          <label className={`${label} flex-1`}>
            วันสิ้นสุด
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              className={field}
            />
          </label>
        </div>
        <p className="text-xs text-foreground/50">
          ต้องมีทั้งวันเริ่มและวันสิ้นสุด กราฟ burndown ในหน้า Reports จึงจะขึ้น
        </p>
        {dateOrderBad && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            วันสิ้นสุดต้องไม่มาก่อนวันเริ่ม
          </p>
        )}
        <div className="mt-1 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-foreground/20 px-3 py-1.5 text-sm hover:bg-foreground/5"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={busy || dateOrderBad}
            aria-busy={busy}
            className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background disabled:opacity-50"
          >
            {busy ? "กำลังบันทึก…" : mode === "create" ? "สร้าง" : "บันทึก"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function StoryPoints({
  card,
  editable,
  onSaved,
  projectKey,
}: {
  card: BacklogCard;
  editable: boolean;
  onSaved: (points: number | null, version: number) => void;
  projectKey: string;
}) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(card.storyPoints?.toString() ?? "");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const points = val.trim() === "" ? null : Number(val);
    try {
      const res = await fetch(`/api/issues/${card.key}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storyPoints: points, version: card.version }),
      });
      if (!res.ok) throw new Error();
      const { issue } = await res.json();
      onSaved(issue.storyPoints ?? null, issue.version);
      setEditing(false);
    } catch {
      setVal(card.storyPoints?.toString() ?? "");
    } finally {
      setBusy(false);
    }
  }

  if (!editable) {
    return (
      <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-foreground/10 px-1.5 text-xs">
        {card.storyPoints ?? "–"}
      </span>
    );
  }
  return editing ? (
    <input
      autoFocus
      type="number"
      min={0}
      value={val}
      disabled={busy}
      onChange={(e) => setVal(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") save();
        if (e.key === "Escape") setEditing(false);
      }}
      onPointerDown={(e) => e.stopPropagation()}
      className="h-6 w-12 rounded border border-foreground/20 bg-background px-1 text-xs"
      title={`SP · ${projectKey}`}
    />
  ) : (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => setEditing(true)}
      className="flex h-6 min-w-6 items-center justify-center rounded-full bg-foreground/10 px-1.5 text-xs hover:bg-foreground/20"
      title="แก้ story points"
    >
      {card.storyPoints ?? "+"}
    </button>
  );
}

function Row({
  card,
  icon,
  canRank,
  onPointsSaved,
  projectKey,
}: {
  card: BacklogCard;
  icon?: string;
  canRank: boolean;
  onPointsSaved: (id: string, points: number | null, version: number) => void;
  projectKey: string;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: card._id, disabled: !canRank });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-2 rounded-md border border-foreground/10 bg-background px-3 py-2 text-sm ${
        canRank ? "cursor-grab active:cursor-grabbing" : ""
      } ${isDragging ? "opacity-40" : ""}`}
      {...(canRank ? { ...listeners, ...attributes } : {})}
    >
      <span title="ประเภทงาน">{icon}</span>
      <Link
        href={`/projects/${projectKey}/issues/${card.key}`}
        className="font-mono text-xs text-foreground/50 hover:underline"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {card.key}
      </Link>
      <span className="flex-1">{card.summary}</span>
      <span className="rounded-full border border-foreground/15 px-2 py-0.5 text-xs text-foreground/60">
        {card.statusName}
      </span>
      <StoryPoints
        card={card}
        editable={canRank}
        projectKey={projectKey}
        onSaved={(p, v) => onPointsSaved(card._id, p, v)}
      />
    </div>
  );
}

function Container({
  id,
  children,
  empty,
}: {
  id: string;
  children: React.ReactNode;
  empty: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-14 flex-col gap-1 rounded-lg border p-2 transition-colors ${
        isOver
          ? "border-foreground/40 bg-foreground/5"
          : "border-foreground/10 bg-foreground/[0.02]"
      }`}
    >
      {children}
      {empty && (
        <p className="px-1 py-3 text-center text-xs text-foreground/40">
          ลากงานมาที่นี่
        </p>
      )}
    </div>
  );
}

export default function BacklogClient({
  projectKey,
  sprints: initialSprints,
  backlog: initialBacklog,
  typeIcons,
  canRank,
  canManageSprint,
  nextSprintName,
}: Props) {
  const router = useRouter();
  const [sprints, setSprints] = useState<SprintGroup[]>(initialSprints);
  const [backlog, setBacklog] = useState<BacklogCard[]>(initialBacklog);
  const [error, setError] = useState<string | null>(null);
  /** null = ปิด, "create" = สร้างใหม่, SprintGroup = แก้ไขตัวนั้น */
  const [form, setForm] = useState<"create" | SprintGroup | null>(null);

  // state ด้านบนเป็นสำเนาไว้ทำ optimistic update ตอนลาก — ต้อง sync เมื่อ
  // router.refresh() ส่ง props ชุดใหม่มา ไม่งั้นผลจากปุ่มสร้าง/แก้ไข/เริ่ม/ปิด sprint
  // จะไม่ขึ้นบนจอ (pattern "ปรับ state ตอน props เปลี่ยน" ของ React)
  const [serverSprints, setServerSprints] = useState(initialSprints);
  const [serverBacklog, setServerBacklog] = useState(initialBacklog);
  if (serverSprints !== initialSprints || serverBacklog !== initialBacklog) {
    setServerSprints(initialSprints);
    setServerBacklog(initialBacklog);
    setSprints(initialSprints);
    setBacklog(initialBacklog);
  }
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);
  const dndOn = canRank && mounted;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  // containers: backlog + sprint ตามลำดับ (map id → cards)
  const cardsById = useMemo(() => {
    const m = new Map<string, BacklogCard>();
    for (const c of backlog) m.set(c._id, c);
    for (const s of sprints) for (const c of s.cards) m.set(c._id, c);
    return m;
  }, [backlog, sprints]);

  function containerOf(cardId: string): string | null {
    if (backlog.some((c) => c._id === cardId)) return BACKLOG;
    const s = sprints.find((s) => s.cards.some((c) => c._id === cardId));
    return s ? s._id : null;
  }

  function getList(containerId: string): BacklogCard[] {
    return containerId === BACKLOG
      ? backlog
      : (sprints.find((s) => s._id === containerId)?.cards ?? []);
  }

  function setList(containerId: string, cards: BacklogCard[]) {
    if (containerId === BACKLOG) setBacklog(cards);
    else
      setSprints((prev) =>
        prev.map((s) => (s._id === containerId ? { ...s, cards } : s)),
      );
  }

  async function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    const from = containerOf(activeId);
    if (!from) return;
    // over อาจเป็น card หรือ container
    const to =
      overId === BACKLOG || sprints.some((s) => s._id === overId)
        ? overId
        : containerOf(overId);
    if (!to) return;

    const snapshot = { backlog, sprints };
    const card = cardsById.get(activeId)!;

    // ลบออกจาก from
    const fromList = getList(from).filter((c) => c._id !== activeId);
    // หา index ปลายทาง
    const toListOrig = from === to ? fromList : getList(to);
    let idx = toListOrig.findIndex((c) => c._id === overId);
    if (idx === -1) idx = toListOrig.length; // ปล่อยบน container ว่าง → ต่อท้าย
    const toList = [...toListOrig];
    toList.splice(idx, 0, card);

    // neighbors → rank ใหม่
    const prev = toList[idx - 1]?.rank ?? null;
    const next = toList[idx + 1]?.rank ?? null;

    // อัปเดต state (optimistic)
    setError(null);
    if (from === to) {
      setList(to, toList);
    } else {
      setList(from, fromList);
      setList(to, toList);
    }

    const sprintId = to === BACKLOG ? null : to;
    try {
      const res = await fetch(`/api/issues/${card.key}/rank`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prevRank: prev,
          nextRank: next,
          ...(from === to ? {} : { sprintId }),
        }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => null);
        throw new Error(b?.error?.message ?? "ย้ายไม่สำเร็จ");
      }
      const { issue } = await res.json();
      // sync rank/version ที่ server คืน
      const patch = (c: BacklogCard) =>
        c._id === activeId
          ? { ...c, rank: issue.rank, version: issue.version, sprintId }
          : c;
      setBacklog((l) => l.map(patch));
      setSprints((ss) => ss.map((s) => ({ ...s, cards: s.cards.map(patch) })));
    } catch (err) {
      setBacklog(snapshot.backlog);
      setSprints(snapshot.sprints);
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    }
  }

  function onPointsSaved(id: string, points: number | null, version: number) {
    const patch = (c: BacklogCard) =>
      c._id === id ? { ...c, storyPoints: points, version } : c;
    setBacklog((l) => l.map(patch));
    setSprints((ss) => ss.map((s) => ({ ...s, cards: s.cards.map(patch) })));
  }

  async function sprintAction(url: string, body?: unknown) {
    setError(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        const b = await res.json().catch(() => null);
        throw new Error(b?.error?.message ?? "ทำรายการไม่สำเร็จ");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    }
  }

  /** คืน error message ถ้าไม่สำเร็จ, null ถ้าสำเร็จ */
  async function saveSprint(values: {
    name: string;
    goal: string;
    startDate: string;
    endDate: string;
  }): Promise<string | null> {
    const editing = form !== "create" && form !== null ? form : null;
    const body = {
      name: values.name,
      goal: values.goal.trim() === "" ? null : values.goal,
      startDate: values.startDate,
      endDate: values.endDate,
    };
    try {
      const res = await fetch(
        editing
          ? `/api/sprints/${editing._id}`
          : `/api/projects/${projectKey}/sprints`,
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      if (!res.ok) {
        const b = await res.json().catch(() => null);
        return b?.error?.message ?? "บันทึกไม่สำเร็จ";
      }
      router.refresh();
      return null;
    } catch {
      return "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้";
    }
  }

  const sumPoints = (cards: BacklogCard[]) =>
    cards.reduce((s, c) => s + (c.storyPoints ?? 0), 0);

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      <DndContext
        id="peng-backlog-dnd"
        sensors={sensors}
        onDragEnd={dndOn ? onDragEnd : undefined}
      >
        {sprints.map((s) => (
          <section key={s._id} className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="font-semibold">{s.name}</h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    s.state === "ACTIVE"
                      ? "bg-green-500/15 text-green-600 dark:text-green-400"
                      : "bg-foreground/10 text-foreground/60"
                  }`}
                >
                  {s.state}
                </span>
                <span className="text-xs text-foreground/50">
                  {s.cards.length} งาน · {sumPoints(s.cards)} pts
                  {s.startDate && s.endDate
                    ? ` · ${toDateInput(s.startDate)} → ${toDateInput(s.endDate)}`
                    : " · ยังไม่ตั้งวันที่"}
                </span>
              </div>
              {canManageSprint && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setForm(s)}
                    className="rounded-md border border-foreground/20 px-3 py-1 text-xs hover:bg-foreground/5"
                  >
                    แก้ไข
                  </button>
                  {s.state === "FUTURE" && (
                    <button
                      type="button"
                      onClick={() =>
                        sprintAction(`/api/sprints/${s._id}/start`)
                      }
                      className="rounded-md bg-foreground px-3 py-1 text-xs font-medium text-background"
                    >
                      เริ่ม Sprint
                    </button>
                  )}
                  {s.state === "ACTIVE" && (
                    <button
                      type="button"
                      onClick={() =>
                        sprintAction(`/api/sprints/${s._id}/complete`, {
                          moveUnfinishedTo: "backlog",
                        })
                      }
                      className="rounded-md border border-foreground/20 px-3 py-1 text-xs hover:bg-foreground/5"
                    >
                      ปิด Sprint
                    </button>
                  )}
                </div>
              )}
            </div>
            <SortableContext
              items={s.cards.map((c) => c._id)}
              strategy={verticalListSortingStrategy}
            >
              <Container id={s._id} empty={s.cards.length === 0}>
                {s.cards.map((c) => (
                  <Row
                    key={c._id}
                    card={c}
                    icon={typeIcons[c.typeId]}
                    canRank={dndOn}
                    onPointsSaved={onPointsSaved}
                    projectKey={projectKey}
                  />
                ))}
              </Container>
            </SortableContext>
          </section>
        ))}

        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="font-semibold">Backlog</h2>
              <span className="text-xs text-foreground/50">
                {backlog.length} งาน · {sumPoints(backlog)} pts
              </span>
            </div>
            {canManageSprint && (
              <button
                type="button"
                onClick={() => setForm("create")}
                className="rounded-md border border-foreground/20 px-3 py-1 text-xs hover:bg-foreground/5"
              >
                + สร้าง Sprint
              </button>
            )}
          </div>
          <SortableContext
            items={backlog.map((c) => c._id)}
            strategy={verticalListSortingStrategy}
          >
            <Container id={BACKLOG} empty={backlog.length === 0}>
              {backlog.map((c) => (
                <Row
                  key={c._id}
                  card={c}
                  icon={typeIcons[c.typeId]}
                  canRank={dndOn}
                  onPointsSaved={onPointsSaved}
                  projectKey={projectKey}
                />
              ))}
            </Container>
          </SortableContext>
        </section>
      </DndContext>

      {form && (
        <SprintFormModal
          mode={form === "create" ? "create" : "edit"}
          initial={
            form === "create"
              ? { name: nextSprintName, goal: "", startDate: "", endDate: "" }
              : {
                  name: form.name,
                  goal: form.goal ?? "",
                  startDate: toDateInput(form.startDate),
                  endDate: toDateInput(form.endDate),
                }
          }
          onClose={() => setForm(null)}
          onSubmit={saveSprint}
        />
      )}
    </div>
  );
}

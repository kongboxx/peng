"use client";

import Link from "next/link";
import { useState } from "react";

import {
  addSubtaskAction,
  toggleSubtaskAction,
} from "@/app/(app)/projects/[projectKey]/issues/actions";
import type { SubtaskView } from "@/server/services/subtask.service";

export function SubtaskChecklist({
  projectKey,
  parentKey,
  initial,
  canCreate,
  canToggle,
}: {
  projectKey: string;
  parentKey: string;
  initial: SubtaskView[];
  canCreate: boolean;
  canToggle: boolean;
}) {
  const [items, setItems] = useState<SubtaskView[]>(initial);
  const [text, setText] = useState("");
  const [adding, setAdding] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const doneCount = items.filter((i) => i.done).length;
  const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;

  async function toggle(target: SubtaskView) {
    if (!canToggle || busyKey) return;
    setError(null);
    setBusyKey(target.key);
    // optimistic flip
    const next = !target.done;
    setItems((prev) =>
      prev.map((i) => (i.key === target.key ? { ...i, done: next } : i)),
    );
    const res = await toggleSubtaskAction(
      projectKey,
      parentKey,
      target.key,
      next,
    );
    if ("error" in res) {
      // revert
      setItems((prev) =>
        prev.map((i) =>
          i.key === target.key ? { ...i, done: target.done } : i,
        ),
      );
      setError(res.error);
    } else {
      setItems((prev) =>
        prev.map((i) => (i.key === target.key ? res.subtask : i)),
      );
    }
    setBusyKey(null);
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || adding) return;
    setError(null);
    setAdding(true);
    const res = await addSubtaskAction(projectKey, parentKey, clean);
    if ("error" in res) {
      setError(res.error);
    } else {
      setItems((prev) => [...prev, res.subtask]);
      setText("");
    }
    setAdding(false);
  }

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">
          งานย่อย{" "}
          {items.length > 0 && (
            <span className="text-muted">
              ({doneCount}/{items.length})
            </span>
          )}
        </h2>
        {items.length > 0 && <span className="text-xs text-muted">{pct}%</span>}
      </div>

      {items.length > 0 && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-hover">
          <div
            className="h-full rounded-full bg-accent transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
        {items.length === 0 && (
          <li className="px-3 py-2 text-sm text-muted">ยังไม่มีงานย่อย</li>
        )}
        {items.map((s) => (
          <li
            key={s.key}
            className="flex items-center gap-2.5 px-3 py-2 text-sm"
          >
            <input
              type="checkbox"
              checked={s.done}
              disabled={!canToggle || busyKey === s.key}
              onChange={() => toggle(s)}
              aria-label={`ทำเครื่องหมายเสร็จ ${s.key}`}
              className="h-4 w-4 shrink-0 cursor-pointer disabled:cursor-default"
              style={{ accentColor: "var(--accent)" }}
            />
            <span className="shrink-0 text-base">{s.typeIcon}</span>
            <Link
              href={`/projects/${projectKey}/issues/${s.key}`}
              className="min-w-0 flex-1 truncate hover:underline"
            >
              <span
                className={
                  s.done ? "text-muted line-through" : "text-foreground"
                }
              >
                {s.summary}
              </span>
            </Link>
            <span className="shrink-0 rounded bg-surface px-1.5 py-0.5 text-[11px] text-muted">
              {s.statusName}
            </span>
            <span className="shrink-0 font-pixel text-xs text-muted">
              {s.key}
            </span>
          </li>
        ))}
      </ul>

      {error && <p className="text-xs text-red-600">{error}</p>}

      {canCreate && (
        <form onSubmit={add} className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="เพิ่มงานย่อย…"
            className="flex-1 rounded-md border border-border bg-background px-3 py-1.5 text-sm outline-none transition-colors focus:border-accent"
          />
          <button
            type="submit"
            disabled={adding || !text.trim()}
            className="shrink-0 rounded-md border border-border px-3 py-1.5 text-sm font-medium transition-colors hover:bg-surface-hover disabled:opacity-60"
          >
            {adding ? "กำลังเพิ่ม…" : "เพิ่ม"}
          </button>
        </form>
      )}
    </section>
  );
}

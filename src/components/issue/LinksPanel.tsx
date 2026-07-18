"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import {
  linkIssueAction,
  unlinkIssueAction,
  searchLinkTargetsAction,
} from "@/app/(app)/projects/[projectKey]/issues/actions";
import { LINK_RELATIONSHIPS, type LinkType } from "@/lib/constants";
import type {
  IssueLinkView,
  LinkTargetOption,
} from "@/server/services/issue-link.service";

const TYPE_ORDER: Record<LinkType, number> = {
  blocks: 0,
  relates: 1,
  duplicates: 2,
};

/** เรียงเหมือนฝั่ง service (ชนิด→ทิศ→key) เพื่อให้จัดกลุ่มต่อเนื่องได้ */
function sortLinks(list: IssueLinkView[]): IssueLinkView[] {
  return [...list].sort(
    (a, b) =>
      TYPE_ORDER[a.type] - TYPE_ORDER[b.type] ||
      a.direction.localeCompare(b.direction) ||
      a.key.localeCompare(b.key, undefined, { numeric: true }),
  );
}

/**
 * แผงลิงก์งาน (issue links) — จัดกลุ่มตามความสัมพันธ์ + ฟอร์มเพิ่มลิงก์แบบ typeahead.
 * แยกจาก <form> แก้ไขงาน (ไม่ชน optimistic lock) เหมือนแผงงานย่อย/ผู้ติดตาม.
 */
export function LinksPanel({
  projectKey,
  currentKey,
  initialLinks,
  canEdit,
}: {
  projectKey: string;
  currentKey: string;
  initialLinks: IssueLinkView[];
  canEdit: boolean;
}) {
  const [links, setLinks] = useState(() => sortLinks(initialLinks));
  const [adding, setAdding] = useState(false);
  const [relationship, setRelationship] = useState<string>(
    LINK_RELATIONSHIPS[0].value,
  );
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LinkTargetOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const boxRef = useRef<HTMLDivElement>(null);

  // typeahead: ค้นหางานปลายทางแบบ debounce เมื่อฟอร์มเปิดอยู่
  useEffect(() => {
    if (!adding) return;
    const t = setTimeout(async () => {
      const res = await searchLinkTargetsAction(projectKey, currentKey, query);
      if ("error" in res) setError(res.error);
      else setResults(res.results);
    }, 200);
    return () => clearTimeout(t);
  }, [adding, query, projectKey, currentKey]);

  // ปิด dropdown เมื่อคลิกนอกกล่อง
  useEffect(() => {
    if (!adding) return;
    function onDown(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setAdding(false);
      }
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [adding]);

  const groups = useMemo(() => {
    const out: { label: string; items: IssueLinkView[] }[] = [];
    for (const l of links) {
      const last = out[out.length - 1];
      if (last && last.label === l.label) last.items.push(l);
      else out.push({ label: l.label, items: [l] });
    }
    return out;
  }, [links]);

  function add(targetKey: string) {
    setError(null);
    startTransition(async () => {
      const res = await linkIssueAction(
        projectKey,
        currentKey,
        relationship,
        targetKey,
      );
      if ("error" in res) {
        setError(res.error);
        return;
      }
      setLinks((prev) => sortLinks([...prev, res.link]));
      setQuery("");
      setResults([]);
      setAdding(false);
    });
  }

  function remove(id: string) {
    setError(null);
    startTransition(async () => {
      const res = await unlinkIssueAction(projectKey, currentKey, id);
      if ("error" in res) {
        setError(res.error);
        return;
      }
      setLinks((prev) => prev.filter((l) => l.id !== id));
    });
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">
          ลิงก์งาน{links.length > 0 && ` (${links.length})`}
        </h2>
        {canEdit && !adding && (
          <button
            type="button"
            onClick={() => {
              setAdding(true);
              setError(null);
            }}
            className="rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-hover"
          >
            + เพิ่มลิงก์
          </button>
        )}
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}

      {canEdit && adding && (
        <div
          ref={boxRef}
          className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              className="rounded-md border border-border bg-background px-2 py-1.5 text-sm outline-none focus:border-accent"
            >
              {LINK_RELATIONSHIPS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <div className="relative min-w-[12rem] flex-1">
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหางานด้วยรหัสหรือหัวข้อ…"
                className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-accent"
              />
              {results.length > 0 && (
                <ul className="modal-panel absolute left-0 right-0 top-9 z-10 max-h-60 overflow-auto rounded-md border border-border bg-background py-1 shadow-lg">
                  {results.map((r) => (
                    <li key={r.key}>
                      <button
                        type="button"
                        onClick={() => add(r.key)}
                        disabled={pending}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-surface-hover disabled:opacity-60"
                      >
                        <span>{r.typeIcon}</span>
                        <span className="font-pixel text-xs text-muted">
                          {r.key}
                        </span>
                        <span className="truncate">{r.summary}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          {query.trim() !== "" && results.length === 0 && (
            <p className="text-xs text-muted">ไม่พบงานที่ตรงกับคำค้น</p>
          )}
        </div>
      )}

      {groups.length === 0 && !adding && (
        <p className="text-sm text-muted">ยังไม่มีลิงก์กับงานอื่น</p>
      )}

      {groups.map((g) => (
        <div key={g.label} className="flex flex-col gap-1.5">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted">
            {g.label}
          </h3>
          <ul className="flex flex-col gap-1.5">
            {g.items.map((l) => (
              <li
                key={l.id}
                className="group flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-2 text-sm"
              >
                <span className="shrink-0">{l.typeIcon}</span>
                <Link
                  href={`/projects/${projectKey}/issues/${l.key}`}
                  className="shrink-0 font-pixel text-xs text-accent hover:underline"
                >
                  {l.key}
                </Link>
                <span
                  className={`min-w-0 flex-1 truncate ${
                    l.done ? "text-muted line-through" : ""
                  }`}
                >
                  {l.summary}
                </span>
                <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                  {l.statusName}
                </span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => remove(l.id)}
                    disabled={pending}
                    aria-label="ลบลิงก์"
                    title="ลบลิงก์"
                    className="shrink-0 rounded p-0.5 text-muted transition-colors hover:bg-surface-hover hover:text-red-600 disabled:opacity-60"
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      aria-hidden
                    >
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

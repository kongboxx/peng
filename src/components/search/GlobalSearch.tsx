"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import type { SearchResult } from "@/server/services/search.service";

interface SearchDict {
  placeholder: string;
  aria: string;
  empty: string;
  hint: string;
  searching: string;
}

const STATUS_DOT: Record<string, string> = {
  TODO: "bg-slate-400",
  IN_PROGRESS: "bg-sky-500",
  DONE: "bg-emerald-500",
};

export function GlobalSearch({ dict }: { dict: SearchDict }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // debounce fetch — setState เกิดใน callback ของ timeout เท่านั้น (ไม่ sync ใน effect)
  useEffect(() => {
    const q = query.trim();
    if (!q) return; // panel ซ่อนอยู่แล้วเมื่อไม่มีคำค้น จึงไม่ต้องล้าง state
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: ctrl.signal,
        });
        if (!res.ok) throw new Error("search failed");
        const body = await res.json();
        setResults(body.results ?? []);
        setActive(0);
      } catch (err) {
        if ((err as Error).name !== "AbortError") setResults([]);
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  // ปิด dropdown เมื่อคลิกนอกกล่อง
  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  // โฟกัสด้วยปุ่ม "/" แบบ Jira (เมื่อไม่ได้อยู่ในช่องกรอกอื่น)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "/") return;
      const el = document.activeElement;
      const typing =
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        (el as HTMLElement)?.isContentEditable;
      if (typing) return;
      e.preventDefault();
      inputRef.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  function go(r: SearchResult) {
    setOpen(false);
    setQuery("");
    setResults([]);
    router.push(`/projects/${r.projectKey}/issues/${r.key}`);
  }

  function goAdvanced() {
    const q = query.trim();
    setOpen(false);
    setQuery("");
    setResults([]);
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (a + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const r = results[active];
      if (r) go(r);
    }
  }

  const showPanel = open && query.trim().length > 0;

  return (
    <div ref={rootRef} className="relative w-full max-w-md">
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
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls="global-search-list"
          aria-label={dict.aria}
          placeholder={dict.placeholder}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="w-full rounded-full border-2 border-border bg-background py-1.5 pl-8 pr-8 text-sm outline-none transition-colors focus:border-accent"
        />
        {!query && (
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-border bg-surface px-1.5 text-[11px] text-muted sm:block">
            /
          </kbd>
        )}
      </div>

      {showPanel && (
        <div
          id="global-search-list"
          role="listbox"
          className="absolute z-30 mt-1 w-full overflow-hidden rounded-2xl border-2 border-border bg-background shadow-lg"
        >
          {loading && results.length === 0 ? (
            <p className="px-3 py-3 text-sm text-muted">{dict.searching}</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-3 text-sm text-muted">{dict.empty}</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto py-1">
              {results.map((r, i) => (
                <li key={r.key} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(r)}
                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors ${
                      i === active ? "bg-accent-soft" : "hover:bg-surface-hover"
                    }`}
                  >
                    <span className="shrink-0 text-base">{r.typeIcon}</span>
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        STATUS_DOT[r.statusCategory] ?? "bg-foreground/30"
                      }`}
                    />
                    <span className="min-w-0 flex-1 truncate">{r.summary}</span>
                    <span className="shrink-0 font-mono text-xs text-muted">
                      {r.key}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={goAdvanced}
            className="flex w-full items-center gap-2 border-t border-border px-3 py-2 text-left text-xs text-muted transition-colors hover:bg-surface-hover hover:text-foreground"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-3.5 w-3.5"
            >
              <path d="M3 6h18M6 12h12M10 18h4" strokeLinecap="round" />
            </svg>
            ค้นหาขั้นสูงทั้งหมด →
          </button>
        </div>
      )}
    </div>
  );
}

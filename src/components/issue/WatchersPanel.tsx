"use client";

import { useState, useTransition } from "react";

import { toggleWatchAction } from "@/app/(app)/projects/[projectKey]/issues/actions";

interface Watcher {
  id: string;
  name: string;
}

function EyeIcon({ off }: { off?: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M3 3l18 18" />}
    </svg>
  );
}

/**
 * แผงผู้ติดตาม (FR-015) — ปุ่ม watch/unwatch ของตัวเอง + รายชื่อผู้ติดตาม.
 * แยกออกนอก <form> แก้ไขงาน (ไม่ผ่าน optimistic lock) ให้กดได้ทุก role.
 */
export function WatchersPanel({
  projectKey,
  issueKey,
  currentUserId,
  currentUserName,
  initialWatchers,
}: {
  projectKey: string;
  issueKey: string;
  currentUserId: string;
  currentUserName: string;
  initialWatchers: Watcher[];
}) {
  const [watchers, setWatchers] = useState(initialWatchers);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const watching = watchers.some((w) => w.id === currentUserId);

  function toggle() {
    setError(null);
    const next = !watching;
    startTransition(async () => {
      const res = await toggleWatchAction(projectKey, issueKey, next);
      if ("error" in res) {
        setError(res.error);
        return;
      }
      // sync รายชื่อในเครื่องให้ตรงผลจริง
      setWatchers((prev) => {
        if (next) {
          return prev.some((w) => w.id === currentUserId)
            ? prev
            : [...prev, { id: currentUserId, name: currentUserName }];
        }
        return prev.filter((w) => w.id !== currentUserId);
      });
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border-2 border-border bg-surface p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
          ผู้ติดตาม ({watchers.length})
        </h2>
        <button
          type="button"
          onClick={toggle}
          disabled={pending}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-60 ${
            watching
              ? "border-accent bg-accent-soft text-accent"
              : "border-border text-foreground hover:bg-surface-hover"
          }`}
        >
          <EyeIcon off={!watching} />
          {watching ? "กำลังติดตาม" : "ติดตาม"}
        </button>
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}

      {watchers.length === 0 ? (
        <p className="text-xs text-muted">ยังไม่มีผู้ติดตาม</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {watchers.map((w) => (
            <li key={w.id} className="flex items-center gap-2 text-sm">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/15 text-[10px] font-bold uppercase text-accent">
                {w.name.slice(0, 2)}
              </span>
              <span className="truncate">
                {w.name}
                {w.id === currentUserId && (
                  <span className="text-muted"> (คุณ)</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import { formatDateTime } from "@/i18n/format";
import type { Locale } from "@/i18n/config";

interface Notification {
  _id: string;
  type: string;
  message: string;
  link: string;
  read: boolean;
  createdAt: string;
}

interface NotificationDict {
  title: string;
  empty: string;
  markAll: string;
  aria: string;
}

const POLL_MS = 30_000;

export function NotificationBell({
  locale,
  dict,
}: {
  locale: Locale;
  dict: NotificationDict;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);

  async function load() {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setItems(data.notifications ?? []);
      setUnread(data.unread ?? 0);
    } catch {
      /* เงียบไว้ — โพลใหม่รอบหน้า */
    }
  }

  useEffect(() => {
    // fetch แบบ async — setState เกิดหลัง await ไม่ใช่ตอน render (ปลอดภัย)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, []);

  // ปิด dropdown เมื่อคลิกนอกกล่อง
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  async function markAll() {
    await fetch("/api/notifications/read", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    setItems((xs) => xs.map((x) => ({ ...x, read: true })));
    setUnread(0);
  }

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={dict.aria}
        className="relative flex min-h-11 items-center rounded-md border border-foreground/20 px-3 py-1 hover:bg-foreground/5 lg:min-h-0"
      >
        🔔
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-medium leading-4 text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-10 mt-2 w-80 rounded-md border border-foreground/15 bg-background shadow-lg">
          <div className="flex items-center justify-between border-b border-foreground/10 px-3 py-2">
            <span className="text-sm font-medium">{dict.title}</span>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAll}
                className="text-xs text-foreground/60 hover:underline"
              >
                {dict.markAll}
              </button>
            )}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {items.length === 0 && (
              <li className="px-3 py-6 text-center text-sm text-foreground/50">
                {dict.empty}
              </li>
            )}
            {items.map((n) => (
              <li key={n._id}>
                <Link
                  href={n.link}
                  onClick={() => setOpen(false)}
                  className={`block px-3 py-2 text-sm hover:bg-foreground/5 ${
                    n.read ? "text-foreground/60" : "font-medium"
                  }`}
                >
                  <span className="flex items-start gap-2">
                    {!n.read && (
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-red-600" />
                    )}
                    <span>{n.message}</span>
                  </span>
                  <span className="mt-0.5 block text-xs text-foreground/40">
                    {formatDateTime(n.createdAt, locale)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

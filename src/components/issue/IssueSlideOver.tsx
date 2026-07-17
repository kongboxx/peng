"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";

/**
 * Panel เลื่อนจากขวาครอบรายละเอียดงาน — ใช้กับ intercepting route (@modal)
 * เปิดทับบอร์ด/ลิสต์โดยไม่ออกจาก context. ปิดด้วย ✕ / Esc / คลิกฉากหลัง
 * → router.back() (กลับไปหน้าเดิม, URL ตรง refresh ได้หน้าเต็ม).
 */
export function IssueSlideOver({ children }: { children: ReactNode }) {
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") router.back();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [router]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="รายละเอียดงาน"
      onClick={() => router.back()}
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="slide-over-panel relative flex h-full w-full max-w-4xl flex-col border-l border-border bg-background shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-2.5">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="ปิด"
            className="flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-foreground motion-reduce:transition-none"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
            ปิด
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

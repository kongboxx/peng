"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { LoginForm } from "./LoginForm";

/**
 * Dialog ครอบ LoginForm — เปิด/ปิดผ่าน query (?auth=login) จาก landing.
 * ปิดด้วย: ปุ่ม ✕, กด Esc, หรือคลิกฉากหลัง → กลับหน้าแรก (ลบ query).
 */
export function LoginModal({
  open,
  googleEnabled,
}: {
  open: boolean;
  googleEnabled: boolean;
}) {
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") router.replace("/");
    };
    document.addEventListener("keydown", onKey);
    // ล็อกสกอลล์พื้นหลังตอนเปิด modal
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, router]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="เข้าสู่ระบบ"
      onClick={() => router.replace("/")}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-panel relative w-full max-w-sm rounded-xl border border-border bg-background p-8 shadow-xl"
      >
        <button
          type="button"
          onClick={() => router.replace("/")}
          aria-label="ปิด"
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-hover hover:text-foreground motion-reduce:transition-none"
        >
          <svg
            width="18"
            height="18"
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
        <LoginForm googleEnabled={googleEnabled} />
      </div>
    </div>
  );
}

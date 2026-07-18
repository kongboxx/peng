"use client";

import { useEffect, type ReactNode } from "react";

/**
 * Dialog กลางจอทั่วไป — คุมสถานะเปิด/ปิดจากภายนอก (open/onClose).
 * ปิดด้วย: ปุ่ม ✕, กด Esc, หรือคลิกฉากหลัง. ล็อกสกรอลล์พื้นหลังระหว่างเปิด.
 */
export function Modal({
  open,
  onClose,
  title,
  size = "md",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  size?: "sm" | "md" | "lg";
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  const maxW =
    size === "sm" ? "max-w-sm" : size === "lg" ? "max-w-3xl" : "max-w-xl";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={typeof title === "string" ? title : undefined}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`modal-panel block-edge relative my-4 w-full ${maxW} border-[3px] border-border-strong bg-background`}
      >
        {title && (
          <div className="flex items-center justify-between border-b-[3px] border-border-strong bg-surface px-5 py-3.5">
            <h2 className="text-base font-bold">{title}</h2>
            <CloseButton onClose={onClose} />
          </div>
        )}
        {!title && (
          <div className="absolute right-3 top-3 z-10">
            <CloseButton onClose={onClose} />
          </div>
        )}
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="ปิด"
      className="flex h-8 w-8 items-center justify-center border-2 border-transparent text-muted transition-colors hover:border-border-strong hover:bg-fire hover:text-white motion-reduce:transition-none"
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
  );
}

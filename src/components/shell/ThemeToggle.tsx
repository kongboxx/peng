"use client";

import { useEffect, useState } from "react";

const THEME_COOKIE = "peng_theme";

/**
 * สลับธีมสว่าง/มืด — เขียน data-theme บน <html> ทันที + จำผ่าน cookie
 * (cookie อ่านฝั่ง server ใน layout เพื่อ set ตั้งแต่ SSR กันจอกระพริบ).
 */
export function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null);

  useEffect(() => {
    // resolve ธีมจริงหลัง mount (ต้องพึ่ง DOM/matchMedia ที่ไม่มีตอน SSR)
    // ตั้ง state ครั้งเดียวเพื่อ sync กับ external system — ยอมรับ set-in-effect ตรงนี้
    const forced = document.documentElement.dataset.theme;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDark(
      forced
        ? forced === "dark"
        : window.matchMedia("(prefers-color-scheme: dark)").matches,
    );
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    const theme = next ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    document.cookie = `${THEME_COOKIE}=${theme};path=/;max-age=31536000;samesite=lax`;
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="สลับธีมสว่าง/มืด"
      title="สลับธีมสว่าง/มืด"
      className="flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-hover hover:text-foreground motion-reduce:transition-none"
    >
      {/* ก่อน mount ยังไม่รู้ธีม → ปล่อยว่างกัน hydration mismatch */}
      {dark === null ? (
        <span className="h-[18px] w-[18px]" />
      ) : dark ? (
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      )}
    </button>
  );
}

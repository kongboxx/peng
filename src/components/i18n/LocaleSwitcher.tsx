"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { LOCALE_COOKIE, LOCALES, type Locale } from "@/i18n/config";

const LABEL: Record<Locale, string> = { th: "ไทย", en: "EN" };

/** สลับภาษา: เซ็ต cookie แล้ว refresh ให้ server component โหลด dictionary ใหม่ */
export function LocaleSwitcher({ current }: { current: Locale }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function switchTo(locale: Locale) {
    if (locale === current) return;
    // การเซ็ต document.cookie คือ side-effect ของ browser API ปกติ (ไม่ใช่ mutate state)
    // eslint-disable-next-line react-hooks/immutability
    document.cookie = `${LOCALE_COOKIE}=${locale};path=/;max-age=31536000;samesite=lax`;
    startTransition(() => router.refresh());
  }

  return (
    <div className="flex items-center gap-1" aria-label="เลือกภาษา">
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => switchTo(l)}
          disabled={pending}
          aria-pressed={l === current}
          className={`rounded px-2 py-1 text-xs ${
            l === current
              ? "bg-foreground/10 font-medium"
              : "text-foreground/50 hover:bg-foreground/5"
          }`}
        >
          {LABEL[l]}
        </button>
      ))}
    </div>
  );
}

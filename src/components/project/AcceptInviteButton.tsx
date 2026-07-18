"use client";

import { useState, useTransition } from "react";

import { acceptInvitationAction } from "@/app/invite/[token]/actions";

export function AcceptInviteButton({ token }: { token: string }) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function accept() {
    setError(null);
    startTransition(async () => {
      const res = await acceptInvitationAction(token);
      // สำเร็จ → action redirect (ไม่คืนค่า); คืนค่ามา = error
      if (res && "error" in res) setError(res.error);
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {error && (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700"
        >
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={accept}
        disabled={isPending}
        aria-busy={isPending}
        className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
      >
        {isPending ? "กำลังเข้าร่วม…" : "เข้าร่วมโปรเจกต์"}
      </button>
    </div>
  );
}

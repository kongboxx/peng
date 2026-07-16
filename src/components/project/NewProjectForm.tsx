"use client";

import { useActionState } from "react";

import { createProjectAction } from "@/app/(app)/projects/actions";
import type { FormState } from "@/lib/form";

const initialState: FormState = {};

const inputClass =
  "rounded-md border border-foreground/20 bg-transparent px-3 py-2 outline-none focus:border-foreground/50";

export function NewProjectForm() {
  const [state, formAction, pending] = useActionState(
    createProjectAction,
    initialState,
  );

  return (
    <form
      action={formAction}
      className="flex max-w-md flex-col gap-4"
      noValidate
    >
      {state.error && (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {state.error}
        </p>
      )}

      <label className="flex flex-col gap-1 text-sm">
        <span>Project key</span>
        <input
          name="key"
          required
          placeholder="เช่น PENG"
          className={`${inputClass} uppercase`}
        />
        <span className="text-xs text-foreground/50">
          ตัวอักษร/ตัวเลข 2–10 ตัว ขึ้นต้นด้วยตัวอักษร (ใช้เป็น prefix ของ issue
          เช่น PENG-1)
        </span>
        {state.fieldErrors?.key && (
          <span className="text-xs text-red-600">{state.fieldErrors.key}</span>
        )}
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span>ชื่อโปรเจกต์</span>
        <input name="name" required className={inputClass} />
        {state.fieldErrors?.name && (
          <span className="text-xs text-red-600">{state.fieldErrors.name}</span>
        )}
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span>คำอธิบาย (ไม่บังคับ)</span>
        <textarea name="description" rows={3} className={inputClass} />
      </label>

      <button
        type="submit"
        disabled={pending}
        className="self-start rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-60"
      >
        {pending ? "กำลังสร้าง…" : "สร้างโปรเจกต์"}
      </button>
    </form>
  );
}

"use client";

import { useActionState, useRef, useState } from "react";

import { createProjectAction } from "@/app/(app)/projects/actions";
import type { FormState } from "@/lib/form";
import {
  PROJECT_TEMPLATES,
  DEFAULT_TEMPLATE_ID,
} from "@/lib/project-templates";

const initialState: FormState = {};

const inputClass =
  "rounded-md border border-border bg-background px-3 py-2 outline-none transition-colors focus:border-accent";

/** สร้าง key อัตโนมัติจากชื่อโปรเจกต์แบบ Jira — ตัวอักษรละติน A-Z เท่านั้น
 * หลายคำ → ตัวแรกของแต่ละคำ / คำเดียว → 4 ตัวแรก. ชื่อไทยล้วนจะได้ค่าว่าง (พิมพ์เอง) */
function deriveKey(name: string): string {
  const words = name
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ") // ตัดอักขระที่ไม่ใช่ละติน (รวมภาษาไทย) ทิ้ง
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "";
  const raw =
    words.length === 1 ? words[0].slice(0, 4) : words.map((w) => w[0]).join("");
  return raw.replace(/^[0-9]+/, "").slice(0, 10); // ต้องขึ้นต้นด้วยตัวอักษร
}

/** กรองอินพุต key ให้เหลือเฉพาะ A-Z0-9 พิมพ์ใหญ่ ยาวไม่เกิน 10 */
function sanitizeKey(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 10);
}

export function NewProjectForm() {
  const [state, formAction, pending] = useActionState(
    createProjectAction,
    initialState,
  );

  const [name, setName] = useState("");
  const [projectKey, setProjectKey] = useState("");
  // ผู้ใช้แก้ key เองแล้วหรือยัง — ถ้าแก้แล้วหยุด auto-sync จากชื่อ
  const keyTouched = useRef(false);

  function onNameChange(value: string) {
    setName(value);
    if (!keyTouched.current) setProjectKey(deriveKey(value));
  }

  function onKeyChange(value: string) {
    const next = sanitizeKey(value);
    setProjectKey(next);
    // ล้าง key จนว่าง → กลับไป auto-sync จากชื่ออีกครั้ง
    keyTouched.current = next.length > 0;
  }

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      {state.error && (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {state.error}
        </p>
      )}

      {/* เลือกเทมเพลต */}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">เลือกเทมเพลต</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {PROJECT_TEMPLATES.map((t) => (
            <label
              key={t.id}
              className="group relative flex cursor-pointer flex-col gap-1 rounded-2xl border-2 border-border bg-surface p-4 transition-colors hover:border-accent has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:checked]:ring-1 has-[:checked]:ring-accent"
            >
              <input
                type="radio"
                name="template"
                value={t.id}
                defaultChecked={t.id === DEFAULT_TEMPLATE_ID}
                className="sr-only"
              />
              <span className="flex items-center gap-2">
                <span className="text-xl">{t.icon}</span>
                <span className="font-medium">{t.name}</span>
              </span>
              <span className="text-xs font-medium text-accent">
                {t.tagline}
              </span>
              <span className="text-xs text-muted">{t.description}</span>
              <span className="mt-1 flex flex-wrap gap-1">
                {t.columns.map((c) => (
                  <span
                    key={c}
                    className="rounded bg-surface-hover px-1.5 py-0.5 text-[10px] text-muted"
                  >
                    {c}
                  </span>
                ))}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex max-w-md flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">ชื่อโปรเจกต์</span>
          <input
            name="name"
            required
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            placeholder="เช่น แพลนเอง"
            className={inputClass}
          />
          {state.fieldErrors?.name && (
            <span className="text-xs text-red-600">
              {state.fieldErrors.name}
            </span>
          )}
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Project key</span>
          <input
            name="key"
            required
            value={projectKey}
            onChange={(e) => onKeyChange(e.target.value)}
            placeholder="เช่น PENG"
            className={`${inputClass} font-mono uppercase tracking-wide`}
            aria-describedby="key-preview"
          />
          <span id="key-preview" className="text-xs text-muted">
            {projectKey ? (
              <>
                ตั้งอัตโนมัติจากชื่อ — issue จะขึ้นต้นด้วย{" "}
                <span className="rounded bg-surface-hover px-1.5 py-0.5 font-mono font-medium text-foreground">
                  {projectKey}-1
                </span>{" "}
                (แก้ได้)
              </>
            ) : (
              "ตัวอักษร/ตัวเลข 2–10 ตัว ขึ้นต้นด้วยตัวอักษร (ใช้เป็น prefix ของ issue เช่น PENG-1)"
            )}
          </span>
          {state.fieldErrors?.key && (
            <span className="text-xs text-red-600">
              {state.fieldErrors.key}
            </span>
          )}
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">คำอธิบาย (ไม่บังคับ)</span>
          <textarea name="description" rows={3} className={inputClass} />
        </label>

        <button
          type="submit"
          disabled={pending}
          className="self-start rounded-md bg-accent px-4 py-2 font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          {pending ? "กำลังสร้าง…" : "สร้างโปรเจกต์"}
        </button>
      </div>
    </form>
  );
}

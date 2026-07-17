"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  addCustomFieldAction,
  deleteCustomFieldAction,
  reorderCustomFieldAction,
} from "@/app/(app)/projects/[projectKey]/settings/actions";
import { CUSTOM_FIELD_TYPES, type CustomFieldType } from "@/lib/constants";
import type { FormState } from "@/lib/form";

export interface CustomFieldRow {
  id: string;
  name: string;
  type: CustomFieldType;
  required: boolean;
  optionCount: number;
}

const TYPE_LABEL: Record<CustomFieldType, string> = {
  text: "ข้อความ",
  number: "ตัวเลข",
  select: "ตัวเลือกเดียว",
  multiselect: "หลายตัวเลือก",
  checkbox: "ติ๊กถูก",
  date: "วันที่",
};

const SELECTABLE: CustomFieldType[] = ["select", "multiselect"];
const initialState: FormState = {};
const inputClass =
  "rounded-md border border-border bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-accent";

export function CustomFieldsManager({
  projectKey,
  fields,
  canEdit,
}: {
  projectKey: string;
  fields: CustomFieldRow[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [type, setType] = useState<CustomFieldType>("text");
  const [state, formAction, pending] = useActionState(
    addCustomFieldAction.bind(null, projectKey),
    initialState,
  );

  function del(fieldId: string) {
    if (!confirm("ลบฟิลด์นี้? ค่าที่กรอกไว้ในงานจะถูกซ่อน")) return;
    startTransition(async () => {
      await deleteCustomFieldAction(projectKey, fieldId);
      router.refresh();
    });
  }
  function move(fieldId: string, direction: "up" | "down") {
    startTransition(async () => {
      await reorderCustomFieldAction(projectKey, fieldId, direction);
      router.refresh();
    });
  }

  return (
    <section className="mt-4 flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-foreground/70">
        ฟิลด์กำหนดเอง ({fields.length})
      </h2>

      {fields.length === 0 ? (
        <p className="text-xs text-muted">ยังไม่มีฟิลด์กำหนดเอง</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {fields.map((f, i) => (
            <li
              key={f.id}
              className="flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-2 text-sm"
            >
              <span className="flex-1 font-medium">{f.name}</span>
              <span className="rounded bg-accent-soft px-1.5 py-0.5 text-xs text-accent">
                {TYPE_LABEL[f.type]}
              </span>
              {f.required && (
                <span className="text-xs text-red-600">จำเป็น</span>
              )}
              {SELECTABLE.includes(f.type) && (
                <span className="text-xs text-muted">
                  {f.optionCount} ตัวเลือก
                </span>
              )}
              {canEdit && (
                <span className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => move(f.id, "up")}
                    disabled={i === 0 || isPending}
                    aria-label="เลื่อนขึ้น"
                    className="rounded px-1.5 text-muted hover:bg-surface-hover disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => move(f.id, "down")}
                    disabled={i === fields.length - 1 || isPending}
                    aria-label="เลื่อนลง"
                    className="rounded px-1.5 text-muted hover:bg-surface-hover disabled:opacity-30"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => del(f.id)}
                    disabled={isPending}
                    className="rounded px-1.5 text-red-600 hover:bg-red-500/10 disabled:opacity-40"
                  >
                    ลบ
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit && (
        <form
          action={formAction}
          className="mt-2 flex max-w-md flex-col gap-3 rounded-md border border-dashed border-border p-3"
          noValidate
        >
          <h3 className="text-xs font-semibold text-muted">เพิ่มฟิลด์ใหม่</h3>

          {state.error && (
            <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
              {state.error}
            </p>
          )}

          <label className="flex flex-col gap-1 text-sm">
            <span>ชื่อฟิลด์</span>
            <input name="name" required className={inputClass} />
            {state.fieldErrors?.name && (
              <span className="text-xs text-red-600">
                {state.fieldErrors.name}
              </span>
            )}
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span>ชนิด</span>
            <select
              name="type"
              value={type}
              onChange={(e) => setType(e.target.value as CustomFieldType)}
              className={inputClass}
            >
              {CUSTOM_FIELD_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </label>

          {SELECTABLE.includes(type) && (
            <label className="flex flex-col gap-1 text-sm">
              <span>ตัวเลือก (บรรทัดละ 1 รายการ)</span>
              <textarea
                name="options"
                rows={3}
                placeholder={"ตัวเลือก A\nตัวเลือก B"}
                className={inputClass}
              />
              {state.fieldErrors?.options && (
                <span className="text-xs text-red-600">
                  {state.fieldErrors.options}
                </span>
              )}
            </label>
          )}

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="required" />
            <span>จำเป็นต้องกรอก</span>
          </label>

          <button
            type="submit"
            disabled={pending}
            className="self-start rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {pending ? "กำลังเพิ่ม…" : "เพิ่มฟิลด์"}
          </button>
        </form>
      )}
    </section>
  );
}

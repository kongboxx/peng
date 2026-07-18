"use client";

import { useActionState } from "react";

import { updateProjectAction } from "@/app/(app)/projects/actions";
import type { FormState } from "@/lib/form";

const initialState: FormState = {};

const inputClass =
  "rounded-md border border-foreground/20 bg-transparent px-3 py-2 outline-none focus:border-foreground/50";

export function EditProjectForm({
  projectKey,
  name,
  description,
  canEdit,
}: {
  projectKey: string;
  name: string;
  description?: string;
  canEdit: boolean;
}) {
  const action = updateProjectAction.bind(null, projectKey);
  const [state, formAction, pending] = useActionState(action, initialState);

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
        <span>ชื่อโปรเจกต์</span>
        <input
          name="name"
          defaultValue={name}
          disabled={!canEdit}
          className={inputClass}
        />
        {state.fieldErrors?.name && (
          <span className="text-xs text-red-600">{state.fieldErrors.name}</span>
        )}
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span>คำอธิบาย</span>
        <textarea
          name="description"
          defaultValue={description}
          rows={3}
          disabled={!canEdit}
          className={inputClass}
        />
      </label>

      {canEdit ? (
        <button
          type="submit"
          disabled={pending}
          className="btn-block self-start rounded-full bg-accent px-6 py-2 font-semibold text-white disabled:opacity-60"
        >
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      ) : (
        <p className="text-sm text-foreground/50">
          คุณไม่มีสิทธิ์แก้ไขตั้งค่าโปรเจกต์นี้
        </p>
      )}
    </form>
  );
}

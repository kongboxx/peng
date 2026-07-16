"use client";

import { useActionState } from "react";

import { updateIssueAction } from "@/app/(app)/projects/[projectKey]/issues/actions";
import { PRIORITIES } from "@/lib/constants";
import type { FormState } from "@/lib/form";
import type { PickerOption } from "./types";

const initialState: FormState = {};
const inputClass =
  "rounded-md border border-foreground/20 bg-transparent px-3 py-2 outline-none focus:border-foreground/50";

export function EditIssueForm({
  projectKey,
  issueKey,
  version,
  summary,
  description,
  priority,
  storyPoints,
  assigneeId,
  labels,
  members,
  canEdit,
}: {
  projectKey: string;
  issueKey: string;
  version: number;
  summary: string;
  description?: string;
  priority: string;
  storyPoints?: number | null;
  assigneeId?: string | null;
  labels: string[];
  members: PickerOption[];
  canEdit: boolean;
}) {
  const action = updateIssueAction.bind(null, projectKey, issueKey);
  const [state, formAction, pending] = useActionState(action, initialState);

  return (
    <form
      action={formAction}
      className="flex max-w-lg flex-col gap-4"
      noValidate
    >
      {/* optimistic lock: ส่ง version ที่โหลดมา (BR-011) */}
      <input type="hidden" name="version" value={version} />

      {state.error && (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {state.error}
        </p>
      )}

      <label className="flex flex-col gap-1 text-sm">
        <span>หัวข้องาน</span>
        <input
          name="summary"
          defaultValue={summary}
          maxLength={255}
          disabled={!canEdit}
          className={inputClass}
        />
        {state.fieldErrors?.summary && (
          <span className="text-xs text-red-600">
            {state.fieldErrors.summary}
          </span>
        )}
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span>รายละเอียด</span>
        <textarea
          name="description"
          defaultValue={description}
          rows={4}
          disabled={!canEdit}
          className={inputClass}
        />
      </label>

      <div className="flex gap-4">
        <label className="flex flex-1 flex-col gap-1 text-sm">
          <span>ความสำคัญ</span>
          <select
            name="priority"
            defaultValue={priority}
            disabled={!canEdit}
            className={inputClass}
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-1 flex-col gap-1 text-sm">
          <span>Story points</span>
          <input
            name="storyPoints"
            type="number"
            min={0}
            defaultValue={storyPoints ?? ""}
            disabled={!canEdit}
            className={inputClass}
          />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        <span>ผู้รับผิดชอบ</span>
        <select
          name="assigneeId"
          defaultValue={assigneeId ?? ""}
          disabled={!canEdit}
          className={inputClass}
        >
          <option value="">— ไม่ระบุ —</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span>ป้ายกำกับ (คั่นด้วย , )</span>
        <input
          name="labels"
          defaultValue={labels.join(", ")}
          disabled={!canEdit}
          className={inputClass}
        />
      </label>

      {canEdit ? (
        <button
          type="submit"
          disabled={pending}
          className="self-start rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-60"
        >
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      ) : (
        <p className="text-sm text-foreground/50">
          คุณไม่มีสิทธิ์แก้ไขงานในโปรเจกต์นี้ (Viewer)
        </p>
      )}
    </form>
  );
}

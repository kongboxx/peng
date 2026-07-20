"use client";

import { useActionState, useEffect, useRef } from "react";

import {
  createIssueAction,
  createIssueModalAction,
  type CreateIssueState,
} from "@/app/(app)/projects/[projectKey]/issues/actions";
import { PRIORITIES, DEFAULT_PRIORITY } from "@/lib/constants";
import { RichTextEditor } from "@/components/editor/RichTextEditor";
import { CustomFieldInputs } from "./CustomFieldInputs";
import type { IssueTypeOption, PickerOption, CustomFieldView } from "./types";

const initialState: CreateIssueState = {};
const inputClass =
  "rounded-md border border-foreground/20 bg-transparent px-3 py-2 outline-none focus:border-foreground/50";

export function NewIssueForm({
  projectKey,
  issueTypes,
  members,
  parents,
  customFields,
  defaultTypeId,
  onCreated,
}: {
  projectKey: string;
  issueTypes: IssueTypeOption[];
  members: PickerOption[];
  parents: PickerOption[];
  customFields: CustomFieldView[];
  /** ตั้งประเภทงานไว้ล่วงหน้า เช่นเข้ามาจากปุ่ม "สร้าง Epic" บนหน้า Roadmap */
  defaultTypeId?: string;
  /** โหมด modal: สร้างเสร็จเรียก callback แทนการ redirect ออกจากหน้า */
  onCreated?: (key: string) => void;
}) {
  const action = onCreated
    ? createIssueModalAction.bind(null, projectKey)
    : createIssueAction.bind(null, projectKey);
  const [state, formAction, pending] = useActionState<
    CreateIssueState,
    FormData
  >(action, initialState);

  // โหมด modal: เมื่อสร้างสำเร็จ เรียก onCreated ครั้งเดียวต่อการสร้าง
  const lastCreated = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (
      state.ok &&
      state.createdKey &&
      state.createdKey !== lastCreated.current
    ) {
      lastCreated.current = state.createdKey;
      onCreated?.(state.createdKey);
    }
  }, [state, onCreated]);

  return (
    <form
      action={formAction}
      className={`flex flex-col gap-4 ${onCreated ? "w-full" : "max-w-lg"}`}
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
        <span>ประเภทงาน</span>
        <select
          name="typeId"
          required
          className={inputClass}
          defaultValue={defaultTypeId ?? ""}
        >
          <option value="" disabled>
            — เลือกประเภท —
          </option>
          {issueTypes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.icon} {t.name}
            </option>
          ))}
        </select>
        {state.fieldErrors?.typeId && (
          <span className="text-xs text-red-600">
            {state.fieldErrors.typeId}
          </span>
        )}
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span>หัวข้องาน</span>
        <input name="summary" required maxLength={255} className={inputClass} />
        {state.fieldErrors?.summary && (
          <span className="text-xs text-red-600">
            {state.fieldErrors.summary}
          </span>
        )}
      </label>

      <div className="flex flex-col gap-1 text-sm">
        <span>รายละเอียด (ไม่บังคับ)</span>
        <RichTextEditor name="description" placeholder="เพิ่มรายละเอียดงาน…" />
      </div>

      <div className="flex gap-4">
        <label className="flex flex-1 flex-col gap-1 text-sm">
          <span>ความสำคัญ</span>
          <select
            name="priority"
            className={inputClass}
            defaultValue={DEFAULT_PRIORITY}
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
            className={inputClass}
          />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        <span>งานหลัก / parent (ไม่บังคับ)</span>
        <select name="parentId" className={inputClass} defaultValue="">
          <option value="">— ไม่มี —</option>
          {parents.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        {state.fieldErrors?.parentId && (
          <span className="text-xs text-red-600">
            {state.fieldErrors.parentId}
          </span>
        )}
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span>ผู้รับผิดชอบ (ไม่บังคับ)</span>
        <select name="assigneeId" className={inputClass} defaultValue="">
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
          placeholder="frontend, urgent"
          className={inputClass}
        />
      </label>

      <CustomFieldInputs
        fields={customFields}
        fieldErrors={state.fieldErrors}
      />

      <button
        type="submit"
        disabled={pending}
        className="self-start rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-60"
      >
        {pending ? "กำลังสร้าง…" : "สร้าง Issue"}
      </button>
    </form>
  );
}

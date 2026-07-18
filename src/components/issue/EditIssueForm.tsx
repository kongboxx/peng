"use client";

import { useActionState, type ReactNode } from "react";

import { updateIssueAction } from "@/app/(app)/projects/[projectKey]/issues/actions";
import { PRIORITIES } from "@/lib/constants";
import type { FormState } from "@/lib/form";
import { RichTextEditor } from "@/components/editor/RichTextEditor";
import { RichText } from "@/components/editor/RichText";
import { WatchersPanel } from "./WatchersPanel";
import { CustomFieldInputs } from "./CustomFieldInputs";
import type { PickerOption, CustomFieldView, IssueTypeOption } from "./types";

const initialState: FormState = {};
const FORM_ID = "issue-edit";

const fieldClass =
  "w-full border-2 border-border bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-accent disabled:opacity-60";

function PanelRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </span>
      {children}
    </label>
  );
}

export function EditIssueForm({
  projectKey,
  issueKey,
  version,
  typeId,
  issueTypes,
  summary,
  description,
  priority,
  storyPoints,
  assigneeId,
  labels,
  startDate,
  dueDate,
  members,
  watchers,
  currentUserId,
  currentUserName,
  canEdit,
  customFields,
  customFieldValues,
  children,
}: {
  projectKey: string;
  issueKey: string;
  version: number;
  typeId: string;
  issueTypes: IssueTypeOption[];
  summary: string;
  description?: string;
  priority: string;
  storyPoints?: number | null;
  assigneeId?: string | null;
  labels: string[];
  /** วันเริ่ม/กำหนดส่งในรูป yyyy-MM-dd (ค่าเริ่มต้นของ input type=date) */
  startDate?: string;
  dueDate?: string;
  members: PickerOption[];
  watchers: { id: string; name: string }[];
  currentUserId: string;
  currentUserName: string;
  canEdit: boolean;
  customFields: CustomFieldView[];
  customFieldValues: Record<string, unknown>;
  /** ช่องอภิปราย (comments/activity) — render ในคอลัมน์ซ้าย, อยู่นอก form */
  children?: ReactNode;
}) {
  const action = updateIssueAction.bind(null, projectKey, issueKey);
  const [state, formAction, pending] = useActionState(action, initialState);

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      {/* ---------- คอลัมน์ซ้าย: หัวข้อ + รายละเอียด + อภิปราย ---------- */}
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-col gap-1">
          <input
            form={FORM_ID}
            name="summary"
            defaultValue={summary}
            maxLength={255}
            disabled={!canEdit}
            aria-label="หัวข้องาน"
            className="-mx-2 border-2 border-transparent px-2 py-1 text-2xl font-bold outline-none transition-colors hover:border-border focus:border-accent disabled:cursor-default"
          />
          {state.fieldErrors?.summary && (
            <span className="text-xs text-red-600">
              {state.fieldErrors.summary}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <h2 className="text-sm font-semibold">รายละเอียด</h2>
          {canEdit ? (
            <RichTextEditor
              form={FORM_ID}
              name="description"
              defaultValue={description}
              placeholder="เพิ่มรายละเอียดงาน…"
            />
          ) : description ? (
            <RichText html={description} />
          ) : (
            <p className="text-sm text-muted">— ไม่มีรายละเอียด —</p>
          )}
        </div>

        {children}
      </div>

      {/* ---------- คอลัมน์ขวา: แผงข้อมูลงาน (form หลัก) + ผู้ติดตาม ---------- */}
      <div className="flex flex-col gap-4 lg:sticky lg:top-6">
        <form
          id={FORM_ID}
          action={formAction}
          noValidate
          className="block-edge flex flex-col gap-4 border-[3px] border-border-strong bg-surface p-4"
        >
          {/* optimistic lock: ส่ง version ที่โหลดมา (BR-011) */}
          <input type="hidden" name="version" value={version} />

          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
            ข้อมูลงาน
          </h2>

          {state.error && (
            <p
              role="alert"
              className="border-2 border-fire bg-fire-soft px-3 py-2 text-sm font-semibold text-fire"
            >
              {state.error}
            </p>
          )}

          <PanelRow label="ประเภทงาน">
            <select
              name="typeId"
              defaultValue={typeId}
              disabled={!canEdit}
              className={fieldClass}
            >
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
          </PanelRow>

          <PanelRow label="ผู้รับผิดชอบ">
            <select
              name="assigneeId"
              defaultValue={assigneeId ?? ""}
              disabled={!canEdit}
              className={fieldClass}
            >
              <option value="">— ไม่ระบุ —</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </PanelRow>

          <PanelRow label="ความสำคัญ">
            <select
              name="priority"
              defaultValue={priority}
              disabled={!canEdit}
              className={fieldClass}
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </PanelRow>

          <PanelRow label="Story points">
            <input
              name="storyPoints"
              type="number"
              min={0}
              defaultValue={storyPoints ?? ""}
              disabled={!canEdit}
              className={fieldClass}
            />
          </PanelRow>

          <PanelRow label="วันเริ่ม">
            <input
              name="startDate"
              type="date"
              defaultValue={startDate ?? ""}
              disabled={!canEdit}
              className={fieldClass}
            />
          </PanelRow>

          <PanelRow label="กำหนดส่ง">
            <input
              name="dueDate"
              type="date"
              defaultValue={dueDate ?? ""}
              disabled={!canEdit}
              className={fieldClass}
            />
          </PanelRow>

          <PanelRow label="ป้ายกำกับ (คั่นด้วย ,)">
            <input
              name="labels"
              defaultValue={labels.join(", ")}
              disabled={!canEdit}
              placeholder="frontend, urgent"
              className={fieldClass}
            />
          </PanelRow>

          <CustomFieldInputs
            fields={customFields}
            values={customFieldValues}
            disabled={!canEdit}
            fieldErrors={state.fieldErrors}
          />

          {canEdit ? (
            <button
              type="submit"
              disabled={pending}
              className="btn-block mt-1 border-2 border-border-strong bg-accent px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {pending ? "กำลังบันทึก…" : "บันทึกการเปลี่ยนแปลง"}
            </button>
          ) : (
            <p className="text-xs text-muted">
              คุณมีสิทธิ์ดูอย่างเดียว (Viewer) — แก้ไขไม่ได้
            </p>
          )}
        </form>

        <WatchersPanel
          projectKey={projectKey}
          issueKey={issueKey}
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          initialWatchers={watchers}
        />
      </div>
    </div>
  );
}

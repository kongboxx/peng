"use client";

import type { CustomFieldView } from "./types";

const fieldClass =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-accent disabled:opacity-60";

/** ค่าเดิม (จาก issue.customFields) keyed by field id — ใช้เป็น defaultValue */
type Values = Record<string, unknown>;

export function CustomFieldInputs({
  fields,
  values = {},
  disabled = false,
  fieldErrors,
}: {
  fields: CustomFieldView[];
  values?: Values;
  disabled?: boolean;
  fieldErrors?: Record<string, string>;
}) {
  if (fields.length === 0) return null;
  return (
    <>
      {fields.map((f) => {
        const name = `cf_${f.id}`;
        const v = values[f.id];
        const err = fieldErrors?.[`customFields.${f.id}`];
        return (
          <label key={f.id} className="flex flex-col gap-1 text-sm">
            <span>
              {f.name}
              {f.required && <span className="text-red-600"> *</span>}
            </span>

            {f.type === "text" && (
              <input
                name={name}
                defaultValue={typeof v === "string" ? v : ""}
                disabled={disabled}
                className={fieldClass}
              />
            )}

            {f.type === "number" && (
              <input
                name={name}
                type="number"
                defaultValue={typeof v === "number" ? v : ""}
                disabled={disabled}
                className={fieldClass}
              />
            )}

            {f.type === "date" && (
              <input
                name={name}
                type="date"
                defaultValue={
                  v instanceof Date
                    ? v.toISOString().slice(0, 10)
                    : typeof v === "string"
                      ? v.slice(0, 10)
                      : ""
                }
                disabled={disabled}
                className={fieldClass}
              />
            )}

            {f.type === "checkbox" && (
              <span className="flex items-center gap-2">
                {/* hidden mirror: unchecked ก็ยังส่ง false เพื่อให้ update เคลียร์ได้ */}
                <input type="hidden" name={name} value="false" />
                <input
                  type="checkbox"
                  name={name}
                  value="true"
                  defaultChecked={v === true}
                  disabled={disabled}
                />
              </span>
            )}

            {f.type === "select" && (
              <select
                name={name}
                defaultValue={typeof v === "string" ? v : ""}
                disabled={disabled}
                className={fieldClass}
              >
                <option value="">— ไม่ระบุ —</option>
                {f.options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            )}

            {f.type === "multiselect" && (
              <select
                name={name}
                multiple
                defaultValue={Array.isArray(v) ? (v as string[]) : []}
                disabled={disabled}
                className={`${fieldClass} h-auto min-h-24`}
              >
                {f.options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            )}

            {err && <span className="text-xs text-red-600">{err}</span>}
          </label>
        );
      })}
    </>
  );
}

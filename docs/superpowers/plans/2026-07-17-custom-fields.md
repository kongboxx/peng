# Custom Fields Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let each project define its own custom fields (text/number/select/multiselect/checkbox/date) that appear on the new-issue form, the issue detail (inline-editable), and as filters on `/search`.

**Architecture:** Field definitions live embedded on `Project.customFields[]` (mirroring `components`/`versions`/`issueTypes`). Entered values live in a `Schema.Types.Mixed` bag on `Issue.customFields`, keyed by field-def `_id`. A pure `validateCustomFields()` helper normalizes/validates values in the service layer (mirroring the existing hierarchy/assignee dynamic checks), because per-project field defs cannot be typed statically by zod.

**Tech Stack:** Next.js 16.2.10 (App Router, server actions), React 19.2.4, TypeScript strict, Mongoose 9, zod 4, Tailwind v4, vitest 4.

## Global Constraints

- **AGENTS.md:** "This is NOT the Next.js you know" — before writing Next.js-specific code, read the relevant guide under `node_modules/next/dist/docs/`. Heed deprecation notices.
- **Runs on port 3100** (dev). Never touch the user's other project on port 3000.
- **Commit each task directly on `master`.** No branches, no remote push.
- **Commit messages:** conventional-commit, Thai description; every body line ≤100 chars (commitlint `body-max-line-length`); end with `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`.
- **Do NOT commit `.claude/launch.json`** (locally modified to port 3100).
- **Mongoose model-cache gotcha:** after changing `issue.model.ts` or `project.model.ts` schema paths, RESTART the dev server before testing writes — a cached schema silently drops the new path.
- Demo login for live verification: **demo@peng.local / password123** (owns project `PENG`).
- Field `type` is **immutable after creation**; only `name`/`required`/`options` are editable.
- Store option **`_id`** (not label) in issue values, so renaming an option never corrupts stored data.

---

## File Structure

**Create:**

- `src/server/services/custom-fields.ts` — pure helpers: `validateCustomFields()`, `formatCustomFieldValue()`, shared types. No DB, no next/mongoose runtime imports → unit-testable.
- `tests/unit/custom-fields.test.ts` — vitest unit tests for the pure helpers.
- `src/server/validation/custom-field.schema.ts` — zod schemas for field-def CRUD input.
- `src/server/services/custom-field.service.ts` — DB CRUD for field defs (add/update/delete/reorder), Manager+.
- `src/app/(app)/projects/[projectKey]/settings/actions.ts` — server actions wrapping the field-def service.
- `src/components/project/CustomFieldsManager.tsx` — Settings UI (client) for managing field defs.
- `src/components/issue/CustomFieldInputs.tsx` — shared renderer for custom-field form inputs (used by new-issue + detail).

**Modify:**

- `src/lib/constants.ts` — add `CUSTOM_FIELD_TYPES` + `CustomFieldType`.
- `src/server/models/project.model.ts` — add option/def sub-schemas + `customFields` path + `IProject.customFields`.
- `src/server/models/issue.model.ts` — add `customFields` Mixed path + `IIssue.customFields`.
- `src/server/validation/issue.schema.ts` — add `customFields` passthrough to create/update schemas.
- `src/server/services/issue.service.ts` — validate + persist customFields in `createIssue`/`updateIssue`; log per-field activity.
- `src/components/issue/types.ts` — add `CustomFieldView` type.
- `src/app/(app)/projects/[projectKey]/settings/page.tsx` — render `CustomFieldsManager`.
- `src/app/(app)/projects/[projectKey]/issues/new/page.tsx` — pass field defs to `NewIssueForm`.
- `src/components/issue/NewIssueForm.tsx` — render custom-field inputs.
- `src/app/(app)/projects/[projectKey]/issues/actions.ts` — parse `cf_*` from FormData in create/update actions.
- `src/components/issue/EditIssueForm.tsx` — render custom-field inputs (inline edit).
- `src/app/(app)/projects/[projectKey]/issues/[issueKey]/page.tsx` — pass defs + current values to `EditIssueForm`.
- `src/server/services/search.service.ts` — filterable defs in options + `customFieldFilters` in advanced search.
- `src/app/(app)/search/page.tsx` — parse `cf_*` search params.
- `src/components/search/SearchClient.tsx` — render a FilterMenu per filterable custom field + URL encoding.

---

# PHASE 1 — Data model + validation + persistence

## Task 1: Pure helpers `validateCustomFields` + `formatCustomFieldValue`

**Files:**

- Modify: `src/lib/constants.ts`
- Create: `src/server/services/custom-fields.ts`
- Test: `tests/unit/custom-fields.test.ts`

**Interfaces:**

- Consumes: `errors.unprocessable` from `@/server/errors/AppError`.
- Produces:
  - `CUSTOM_FIELD_TYPES: readonly ["text","number","select","multiselect","checkbox","date"]`, `type CustomFieldType`.
  - `interface CustomFieldOptionLike { _id: unknown; label: string }`
  - `interface CustomFieldDefLike { _id: unknown; name: string; type: CustomFieldType; required: boolean; options: CustomFieldOptionLike[] }`
  - `validateCustomFields(defs: CustomFieldDefLike[], raw: Record<string, unknown> | undefined, opts: { partial: boolean }): Record<string, unknown>` — throws `AppError` (UNPROCESSABLE, field `customFields.<id>`) on bad input; returns normalized values keyed by def-id string. Unknown keys stripped. On `partial` update, an omitted field is skipped; a cleared non-required field returns `null`.
  - `formatCustomFieldValue(def: CustomFieldDefLike, value: unknown): string | null` — human-readable string for activity/search (option ids → labels; date → `yyyy-mm-dd`; checkbox → `ใช่`/`ไม่ใช่`).

- [ ] **Step 1: Add the type constant**

In `src/lib/constants.ts`, after the `SUMMARY_MAX` line (line 24), add:

```ts
/** ชนิดฟิลด์กำหนดเอง (custom field) ต่อโปรเจกต์ */
export const CUSTOM_FIELD_TYPES = [
  "text",
  "number",
  "select",
  "multiselect",
  "checkbox",
  "date",
] as const;
export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];
```

- [ ] **Step 2: Write the failing test**

Create `tests/unit/custom-fields.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { isAppError } from "@/server/errors/AppError";
import {
  validateCustomFields,
  formatCustomFieldValue,
  type CustomFieldDefLike,
} from "@/server/services/custom-fields";

const textDef: CustomFieldDefLike = {
  _id: "t1",
  name: "หมายเหตุ",
  type: "text",
  required: false,
  options: [],
};
const reqText: CustomFieldDefLike = { ...textDef, _id: "t2", required: true };
const numDef: CustomFieldDefLike = {
  _id: "n1",
  name: "งบ",
  type: "number",
  required: false,
  options: [],
};
const checkDef: CustomFieldDefLike = {
  _id: "c1",
  name: "เร่งด่วน",
  type: "checkbox",
  required: false,
  options: [],
};
const dateDef: CustomFieldDefLike = {
  _id: "d1",
  name: "เดดไลน์",
  type: "date",
  required: false,
  options: [],
};
const selDef: CustomFieldDefLike = {
  _id: "s1",
  name: "ทีม",
  type: "select",
  required: false,
  options: [
    { _id: "o1", label: "หน้าบ้าน" },
    { _id: "o2", label: "หลังบ้าน" },
  ],
};
const multiDef: CustomFieldDefLike = {
  ...selDef,
  _id: "m1",
  type: "multiselect",
};

describe("validateCustomFields", () => {
  it("normalizes each type", () => {
    const out = validateCustomFields(
      [textDef, numDef, checkDef, dateDef, selDef, multiDef],
      {
        t1: "  hi  ",
        n1: "42",
        c1: "true",
        d1: "2026-07-17",
        s1: "o2",
        m1: ["o1", "o2", "o1"],
      },
      { partial: false },
    );
    expect(out.t1).toBe("hi");
    expect(out.n1).toBe(42);
    expect(out.c1).toBe(true);
    expect(out.d1).toBeInstanceOf(Date);
    expect(out.s1).toBe("o2");
    expect(out.m1).toEqual(["o1", "o2"]); // deduped
  });

  it("enforces required on create", () => {
    try {
      validateCustomFields([reqText], {}, { partial: false });
      throw new Error("should have thrown");
    } catch (err) {
      expect(isAppError(err)).toBe(true);
      if (isAppError(err)) expect(err.field).toBe("customFields.t2");
    }
  });

  it("skips omitted fields on partial update", () => {
    const out = validateCustomFields([reqText], {}, { partial: true });
    expect(out).toEqual({});
  });

  it("clears non-required field to null on partial update", () => {
    const out = validateCustomFields([textDef], { t1: "" }, { partial: true });
    expect(out).toEqual({ t1: null });
  });

  it("rejects an unknown select option", () => {
    expect(() =>
      validateCustomFields([selDef], { s1: "nope" }, { partial: false }),
    ).toThrow();
  });

  it("strips keys with no matching def", () => {
    const out = validateCustomFields(
      [textDef],
      { t1: "keep", zzz: "drop" },
      { partial: false },
    );
    expect(out).toEqual({ t1: "keep" });
  });

  it("rejects a non-numeric number", () => {
    expect(() =>
      validateCustomFields([numDef], { n1: "abc" }, { partial: false }),
    ).toThrow();
  });
});

describe("formatCustomFieldValue", () => {
  it("maps option id to label", () => {
    expect(formatCustomFieldValue(selDef, "o1")).toBe("หน้าบ้าน");
    expect(formatCustomFieldValue(multiDef, ["o1", "o2"])).toBe(
      "หน้าบ้าน, หลังบ้าน",
    );
  });
  it("formats checkbox and empty", () => {
    expect(formatCustomFieldValue(checkDef, false)).toBe("ไม่ใช่");
    expect(formatCustomFieldValue(textDef, "")).toBeNull();
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `npx vitest run tests/unit/custom-fields.test.ts`
Expected: FAIL — cannot resolve `@/server/services/custom-fields`.

- [ ] **Step 4: Implement the helpers**

Create `src/server/services/custom-fields.ts`:

```ts
import { errors } from "@/server/errors/AppError";
import type { CustomFieldType } from "@/lib/constants";

/**
 * Pure helpers สำหรับ custom field — ไม่แตะ DB/next/mongoose (unit-testable).
 * def ถูกส่งเข้ามาเป็นพารามิเตอร์ (มาจาก project.customFields ที่ service โหลดไว้).
 */

export interface CustomFieldOptionLike {
  _id: unknown;
  label: string;
}

export interface CustomFieldDefLike {
  _id: unknown;
  name: string;
  type: CustomFieldType;
  required: boolean;
  options: CustomFieldOptionLike[];
}

const TEXT_MAX = 500;

/**
 * ตรวจ + normalize ค่า custom field เทียบกับ def ของโปรเจกต์.
 * - partial=false (create): required ที่ว่าง → error
 * - partial=true (update): ข้าม field ที่ไม่ถูกส่งมา; ล้างค่า (ว่าง+ไม่ required) → null
 * คืน map (key = String(def._id)) — key แปลกปลอมถูก strip ทิ้ง.
 */
export function validateCustomFields(
  defs: CustomFieldDefLike[],
  raw: Record<string, unknown> | undefined,
  opts: { partial: boolean },
): Record<string, unknown> {
  const input = raw ?? {};
  const out: Record<string, unknown> = {};

  for (const def of defs) {
    const id = String(def._id);
    const present = Object.prototype.hasOwnProperty.call(input, id);
    if (opts.partial && !present) continue;

    const value = input[id];
    const isEmpty =
      value === undefined ||
      value === null ||
      value === "" ||
      (Array.isArray(value) && value.length === 0);

    if (isEmpty) {
      if (def.required) {
        throw errors.unprocessable(
          `กรุณากรอก "${def.name}"`,
          `customFields.${id}`,
        );
      }
      if (opts.partial) out[id] = null; // เคลียร์ค่าเดิม
      continue;
    }

    out[id] = coerce(def, value, id);
  }

  return out;
}

function coerce(def: CustomFieldDefLike, value: unknown, id: string): unknown {
  const fail = (msg: string) =>
    errors.unprocessable(`${def.name}: ${msg}`, `customFields.${id}`);

  switch (def.type) {
    case "text": {
      const s = String(value).trim();
      if (s.length > TEXT_MAX) throw fail(`ยาวเกิน ${TEXT_MAX} ตัวอักษร`);
      return s;
    }
    case "number": {
      const n = typeof value === "number" ? value : Number(value);
      if (!Number.isFinite(n)) throw fail("ต้องเป็นตัวเลข");
      return n;
    }
    case "checkbox":
      return value === true || value === "true" || value === "on";
    case "date": {
      const d = value instanceof Date ? value : new Date(String(value));
      if (Number.isNaN(d.getTime())) throw fail("รูปแบบวันที่ไม่ถูกต้อง");
      return d;
    }
    case "select": {
      const optId = String(value);
      if (!def.options.some((o) => String(o._id) === optId))
        throw fail("ตัวเลือกไม่ถูกต้อง");
      return optId;
    }
    case "multiselect": {
      const arr = Array.isArray(value) ? value : [value];
      const valid = new Set(def.options.map((o) => String(o._id)));
      const ids: string[] = [];
      for (const v of arr) {
        const optId = String(v);
        if (!valid.has(optId)) throw fail("ตัวเลือกไม่ถูกต้อง");
        if (!ids.includes(optId)) ids.push(optId);
      }
      return ids;
    }
    default:
      throw fail("ชนิดฟิลด์ไม่รองรับ");
  }
}

/** แปลงค่าที่เก็บ → ข้อความอ่านง่าย (ใช้ใน activity log / ผลค้นหา). null = ไม่มีค่า */
export function formatCustomFieldValue(
  def: CustomFieldDefLike,
  value: unknown,
): string | null {
  if (value === undefined || value === null || value === "") return null;
  switch (def.type) {
    case "checkbox":
      return value ? "ใช่" : "ไม่ใช่";
    case "date": {
      const d = value instanceof Date ? value : new Date(String(value));
      return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
    }
    case "select": {
      const opt = def.options.find((o) => String(o._id) === String(value));
      return opt?.label ?? null;
    }
    case "multiselect": {
      const arr = Array.isArray(value) ? value : [];
      const labels = arr
        .map((v) => def.options.find((o) => String(o._id) === String(v))?.label)
        .filter((x): x is string => Boolean(x));
      return labels.length ? labels.join(", ") : null;
    }
    default:
      return String(value);
  }
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run tests/unit/custom-fields.test.ts`
Expected: PASS (all cases green).

- [ ] **Step 6: Commit**

```bash
git add src/lib/constants.ts src/server/services/custom-fields.ts tests/unit/custom-fields.test.ts
git commit -m "feat(custom-fields): helper ตรวจ+normalize ค่าฟิลด์กำหนดเอง (pure)"
```

---

## Task 2: Model schemas + zod passthrough + service persistence

**Files:**

- Modify: `src/server/models/project.model.ts`
- Modify: `src/server/models/issue.model.ts`
- Modify: `src/server/validation/issue.schema.ts`
- Modify: `src/server/services/issue.service.ts`

**Interfaces:**

- Consumes: `validateCustomFields`, `formatCustomFieldValue` from Task 1.
- Produces:
  - `IProject.customFields: ICustomFieldDef[]` where `ICustomFieldDef { _id; name; type: CustomFieldType; required: boolean; options: ICustomFieldOption[]; order: number }` and `ICustomFieldOption { _id; label }`.
  - `IIssue.customFields?: Record<string, unknown>`.
  - `createIssueSchema`/`updateIssueSchema` accept optional `customFields: Record<string, unknown>`.
  - `createIssue`/`updateIssue` persist validated custom-field values.

- [ ] **Step 1: Add the field-def sub-schemas to the Project model**

In `src/server/models/project.model.ts`:

Add the import of the type at the top (merge with the existing constants import on lines 4):

```ts
import {
  STATUS_CATEGORIES,
  CUSTOM_FIELD_TYPES,
  type StatusCategory,
  type CustomFieldType,
} from "@/lib/constants";
```

Add these interfaces after `IVersion` (after line 45):

```ts
export interface ICustomFieldOption {
  _id: Types.ObjectId;
  label: string;
}

export interface ICustomFieldDef {
  _id: Types.ObjectId;
  name: string;
  type: CustomFieldType;
  required: boolean;
  options: ICustomFieldOption[];
  order: number;
}
```

Add `customFields` to the `IProject` interface (after `issueTypes: IIssueType[];` on line 64):

```ts
  customFields: ICustomFieldDef[];
```

Add the sub-schemas after `versionSchema` (after line 98):

```ts
const customFieldOptionSchema = new Schema<ICustomFieldOption>({
  label: { type: String, required: true, trim: true },
});

const customFieldDefSchema = new Schema<ICustomFieldDef>({
  name: { type: String, required: true, trim: true },
  type: { type: String, enum: CUSTOM_FIELD_TYPES, required: true },
  required: { type: Boolean, default: false },
  options: { type: [customFieldOptionSchema], default: [] },
  order: { type: Number, required: true },
});
```

Add the path to `projectSchema` (after the `issueTypes` line 129):

```ts
    customFields: { type: [customFieldDefSchema], default: [] },
```

- [ ] **Step 2: Add the Mixed path to the Issue model**

In `src/server/models/issue.model.ts`:

Add to the `IIssue` interface (after `dueDate?: Date | null;` on line 40):

```ts
  customFields?: Record<string, unknown>;
```

Add to `issueSchema` (after the `dueDate` line 84):

```ts
    customFields: { type: Schema.Types.Mixed, default: {} },
```

- [ ] **Step 3: Add the zod passthrough**

In `src/server/validation/issue.schema.ts`, add the same line to BOTH schemas.

In `createIssueSchema` (after the `dueDate` line, line 16):

```ts
  customFields: z.record(z.string(), z.unknown()).optional(),
```

In `updateIssueSchema` (after the `dueDate` line, line 30, before `version`):

```ts
  customFields: z.record(z.string(), z.unknown()).optional(),
```

- [ ] **Step 4: Persist in `createIssue`**

In `src/server/services/issue.service.ts`:

Add the import (after the existing service imports, near line 24):

```ts
import { validateCustomFields, formatCustomFieldValue } from "./custom-fields";
```

In `createIssue`, after `assertAssigneeIsMember(project, data.assigneeId);` (line 131), add:

```ts
const customFields = validateCustomFields(
  project.customFields ?? [],
  data.customFields,
  { partial: false },
);
```

In the `Issue.create({ ... })` call, add `customFields,` (e.g. after the `labels:` line 156):

```ts
    customFields,
```

- [ ] **Step 5: Persist + log in `updateIssue`**

In `updateIssue`, change the destructure on line 269 from:

```ts
const { version, ...rest } = data;
```

to:

```ts
const { version, customFields: rawCustomFields, ...rest } = data;
```

After the existing `$set` build loop (after line 282, the closing `}` of the `for` loop), add:

```ts
// custom fields — validate + เขียนแบบ dotted path เพื่อไม่ทับทั้ง bag
let normalizedCF: Record<string, unknown> | null = null;
if (rawCustomFields !== undefined) {
  normalizedCF = validateCustomFields(
    project.customFields ?? [],
    rawCustomFields,
    { partial: true },
  );
  for (const [k, v] of Object.entries(normalizedCF)) {
    $set[`customFields.${k}`] = v;
  }
}
```

The existing generic activity loop (lines 299-314) iterates `Object.entries($set)`; `customFields.<id>` keys resolve `current[field]` to `undefined` and would log with an ugly field name. Guard them out — change the loop body's first lines from:

```ts
  for (const [field, value] of Object.entries($set)) {
    const before = asStr(
      (current as unknown as Record<string, unknown>)[field],
    );
```

to:

```ts
  for (const [field, value] of Object.entries($set)) {
    if (field.startsWith("customFields.")) continue; // จัดการแยกด้านล่าง
    const before = asStr(
      (current as unknown as Record<string, unknown>)[field],
    );
```

Then, immediately after that generic loop (after line 314, its closing `}`), add the dedicated custom-field activity loop:

```ts
// activity ต่อ custom field ที่เปลี่ยน — ใช้ชื่อฟิลด์ + label ที่อ่านง่าย
if (normalizedCF) {
  const defById = new Map(
    (project.customFields ?? []).map((d) => [d._id.toString(), d]),
  );
  const prev = (current.customFields ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(normalizedCF)) {
    const def = defById.get(k);
    if (!def) continue;
    const before = formatCustomFieldValue(def, prev[k]);
    const after = formatCustomFieldValue(def, v);
    if (before === after) continue;
    await recordActivity({
      issueId: current._id,
      projectId: project._id,
      actorId: userId,
      action: "updated",
      field: def.name,
      from: before,
      to: after,
    }).catch((err) =>
      console.error("[updateIssue] cf activity log failed", err),
    );
  }
}
```

- [ ] **Step 6: Restart the dev server (model-cache gotcha) + typecheck + lint**

The Issue and Project schemas gained new paths — a cached model silently drops them.

Run: `npm run typecheck`
Expected: no errors.

Run: `npm run lint`
Expected: no errors.

If a dev server is already running, stop it and start it fresh via the preview tool (`preview_start` with `{name: "peng"}`) so Mongoose recompiles the schemas.

- [ ] **Step 7: Run the full unit suite**

Run: `npm test`
Expected: PASS — the existing suite plus the Task 1 `custom-fields` tests (66+ green). No behavior change to issues without custom fields.

- [ ] **Step 8: Commit**

```bash
git add src/server/models/project.model.ts src/server/models/issue.model.ts src/server/validation/issue.schema.ts src/server/services/issue.service.ts
git commit -m "feat(custom-fields): เก็บนิยาม+ค่าฟิลด์กำหนดเองใน model และ service"
```

---

# PHASE 2 — Settings CRUD

## Task 3: Field-def zod schemas + `custom-field.service.ts`

**Files:**

- Create: `src/server/validation/custom-field.schema.ts`
- Create: `src/server/services/custom-field.service.ts`

**Interfaces:**

- Consumes: `getProjectForUser` (from `./project.service`), `requireProjectPermission` (rbac), `Project` model, `ICustomFieldDef`, `errors`.
- Produces:
  - `addCustomFieldSchema`, `updateCustomFieldSchema` (zod).
  - `addCustomField(projectKey: string, input: unknown, userId: string): Promise<ICustomFieldDef>`
  - `updateCustomField(projectKey: string, fieldId: string, input: unknown, userId: string): Promise<void>`
  - `deleteCustomField(projectKey: string, fieldId: string, userId: string): Promise<void>`
  - `reorderCustomField(projectKey: string, fieldId: string, direction: "up" | "down", userId: string): Promise<void>`

- [ ] **Step 1: Create the zod schemas**

Create `src/server/validation/custom-field.schema.ts`:

```ts
import { z } from "zod";

import { CUSTOM_FIELD_TYPES } from "@/lib/constants";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "รหัสอ้างอิงไม่ถูกต้อง");
const optionLabel = z.string().trim().min(1, "กรุณากรอกป้ายตัวเลือก").max(100);

export const addCustomFieldSchema = z.object({
  name: z.string().trim().min(1, "กรุณากรอกชื่อฟิลด์").max(100),
  type: z.enum(CUSTOM_FIELD_TYPES),
  required: z.coerce.boolean().default(false),
  options: z.array(z.object({ label: optionLabel })).default([]),
});

export const updateCustomFieldSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  required: z.coerce.boolean().optional(),
  // ส่ง options ทั้งชุด: มี _id = ตัวเดิม, ไม่มี = ตัวใหม่ (service ออก id ให้)
  options: z
    .array(z.object({ _id: objectId.optional(), label: optionLabel }))
    .optional(),
});

export type AddCustomFieldInput = z.input<typeof addCustomFieldSchema>;
export type UpdateCustomFieldInput = z.infer<typeof updateCustomFieldSchema>;
```

- [ ] **Step 2: Create the service**

Create `src/server/services/custom-field.service.ts`:

```ts
import { Types } from "mongoose";

import { connectDB } from "@/server/db/connect";
import { Project, type ICustomFieldDef } from "@/server/models";
import { errors } from "@/server/errors/AppError";
import { requireProjectPermission } from "@/server/auth/rbac";
import {
  addCustomFieldSchema,
  updateCustomFieldSchema,
} from "@/server/validation/custom-field.schema";
import { getProjectForUser } from "./project.service";

const SELECTABLE = new Set(["select", "multiselect"]);

/** โหลด project + guard สิทธิ์แก้ตั้งค่า (Admin/Manager) */
async function loadForManage(projectKey: string, userId: string) {
  const { project } = await getProjectForUser(projectKey, userId);
  requireProjectPermission(
    project.members.map((m) => ({ userId: m.userId.toString(), role: m.role })),
    userId,
    "project:updateSettings",
  );
  return project;
}

/** เพิ่มฟิลด์กำหนดเองใหม่ (Manager+) */
export async function addCustomField(
  projectKey: string,
  input: unknown,
  userId: string,
): Promise<ICustomFieldDef> {
  const data = addCustomFieldSchema.parse(input);
  const project = await loadForManage(projectKey, userId);

  if (SELECTABLE.has(data.type) && data.options.length === 0) {
    throw errors.unprocessable(
      "ฟิลด์แบบตัวเลือกต้องมีอย่างน้อย 1 ตัวเลือก",
      "options",
    );
  }

  const maxOrder = (project.customFields ?? []).reduce(
    (m, f) => Math.max(m, f.order),
    -1,
  );
  const def: ICustomFieldDef = {
    _id: new Types.ObjectId(),
    name: data.name,
    type: data.type,
    required: data.required,
    options: SELECTABLE.has(data.type)
      ? data.options.map((o) => ({ _id: new Types.ObjectId(), label: o.label }))
      : [],
    order: maxOrder + 1,
  };

  await connectDB();
  await Project.updateOne(
    { _id: project._id },
    { $push: { customFields: def } },
  );
  return def;
}

/** แก้ฟิลด์ (name/required/options เท่านั้น — type เปลี่ยนไม่ได้) */
export async function updateCustomField(
  projectKey: string,
  fieldId: string,
  input: unknown,
  userId: string,
): Promise<void> {
  const data = updateCustomFieldSchema.parse(input);
  const project = await loadForManage(projectKey, userId);

  const def = (project.customFields ?? []).find(
    (f) => f._id.toString() === fieldId,
  );
  if (!def) throw errors.notFound("ไม่พบฟิลด์ที่ต้องการแก้");

  const set: Record<string, unknown> = {};
  if (data.name !== undefined) set["customFields.$.name"] = data.name;
  if (data.required !== undefined)
    set["customFields.$.required"] = data.required;

  if (data.options !== undefined && SELECTABLE.has(def.type)) {
    if (data.options.length === 0) {
      throw errors.unprocessable(
        "ฟิลด์แบบตัวเลือกต้องมีอย่างน้อย 1 ตัวเลือก",
        "options",
      );
    }
    // ตัวเดิมเก็บ _id ไว้ (rename ปลอดภัย), ตัวใหม่ออก id ให้
    set["customFields.$.options"] = data.options.map((o) => ({
      _id: o._id ? new Types.ObjectId(o._id) : new Types.ObjectId(),
      label: o.label,
    }));
  }

  if (Object.keys(set).length === 0) return;

  await connectDB();
  await Project.updateOne(
    { _id: project._id, "customFields._id": new Types.ObjectId(fieldId) },
    { $set: set },
  );
}

/** ลบฟิลด์ — ค่าที่กรอกไว้ใน issue กลายเป็น orphan (อ่านข้ามภายหลัง) */
export async function deleteCustomField(
  projectKey: string,
  fieldId: string,
  userId: string,
): Promise<void> {
  const project = await loadForManage(projectKey, userId);
  await connectDB();
  await Project.updateOne(
    { _id: project._id },
    { $pull: { customFields: { _id: new Types.ObjectId(fieldId) } } },
  );
}

/** สลับลำดับกับเพื่อนบ้าน (up/down) */
export async function reorderCustomField(
  projectKey: string,
  fieldId: string,
  direction: "up" | "down",
  userId: string,
): Promise<void> {
  const project = await loadForManage(projectKey, userId);
  const sorted = [...(project.customFields ?? [])].sort(
    (a, b) => a.order - b.order,
  );
  const idx = sorted.findIndex((f) => f._id.toString() === fieldId);
  if (idx === -1) throw errors.notFound("ไม่พบฟิลด์ที่ต้องการย้าย");
  const swapWith = direction === "up" ? idx - 1 : idx + 1;
  if (swapWith < 0 || swapWith >= sorted.length) return; // สุดขอบแล้ว

  const a = sorted[idx];
  const b = sorted[swapWith];
  await connectDB();
  await Project.bulkWrite([
    {
      updateOne: {
        filter: { _id: project._id, "customFields._id": a._id },
        update: { $set: { "customFields.$.order": b.order } },
      },
    },
    {
      updateOne: {
        filter: { _id: project._id, "customFields._id": b._id },
        update: { $set: { "customFields.$.order": a.order } },
      },
    },
  ]);
}
```

- [ ] **Step 3: Typecheck**

Run: `npm run typecheck`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/server/validation/custom-field.schema.ts src/server/services/custom-field.service.ts
git commit -m "feat(custom-fields): service จัดการนิยามฟิลด์ (add/update/delete/reorder)"
```

---

## Task 4: Settings server actions + `CustomFieldsManager` UI

**Files:**

- Create: `src/app/(app)/projects/[projectKey]/settings/actions.ts`
- Create: `src/components/project/CustomFieldsManager.tsx`
- Modify: `src/app/(app)/projects/[projectKey]/settings/page.tsx`

**Interfaces:**

- Consumes: the Task 3 service; `FormState`, `isAppError`, `revalidatePath`.
- Produces:
  - `addCustomFieldAction(projectKey, _prev, formData): Promise<FormState>`
  - `updateCustomFieldAction(projectKey, fieldId, _prev, formData): Promise<FormState>`
  - `deleteCustomFieldAction(projectKey, fieldId): Promise<{ ok: true } | { error: string }>`
  - `reorderCustomFieldAction(projectKey, fieldId, direction): Promise<{ ok: true } | { error: string }>`
  - `CustomFieldsManager` React component + its serializable `CustomFieldRow` prop shape.

- [ ] **Step 1: Create the server actions**

Create `src/app/(app)/projects/[projectKey]/settings/actions.ts`:

```ts
"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/server/auth/session";
import {
  addCustomField,
  updateCustomField,
  deleteCustomField,
  reorderCustomField,
} from "@/server/services/custom-field.service";
import { isAppError } from "@/server/errors/AppError";
import { zodFieldErrors, type FormState } from "@/lib/form";
import { z } from "zod";

/** อ่าน option labels จาก textarea (บรรทัดละตัวเลือก) */
function parseOptionLines(formData: FormData): { label: string }[] {
  const raw = formData.get("options");
  if (typeof raw !== "string") return [];
  return raw
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((label) => ({ label }));
}

const typeSchema = z.enum([
  "text",
  "number",
  "select",
  "multiselect",
  "checkbox",
  "date",
]);

export async function addCustomFieldAction(
  projectKey: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId } = await requireUser();

  const type = typeSchema.safeParse(formData.get("type"));
  if (!type.success) return { fieldErrors: { type: "เลือกชนิดฟิลด์" } };

  const input = {
    name: formData.get("name"),
    type: type.data,
    required: formData.get("required") === "on",
    options: parseOptionLines(formData),
  };

  try {
    await addCustomField(projectKey, input, userId);
  } catch (err) {
    if (err instanceof z.ZodError) return { fieldErrors: zodFieldErrors(err) };
    if (isAppError(err)) {
      return {
        error: err.message,
        fieldErrors: err.field ? { [err.field]: err.message } : undefined,
      };
    }
    console.error("[addCustomFieldAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }

  revalidatePath(`/projects/${projectKey}/settings`);
  return {};
}

export async function updateCustomFieldAction(
  projectKey: string,
  fieldId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId } = await requireUser();

  const input = {
    name: formData.get("name") ?? undefined,
    required: formData.get("required") === "on",
    options: formData.has("options") ? parseOptionLines(formData) : undefined,
  };

  try {
    await updateCustomField(projectKey, fieldId, input, userId);
  } catch (err) {
    if (err instanceof z.ZodError) return { fieldErrors: zodFieldErrors(err) };
    if (isAppError(err)) return { error: err.message };
    console.error("[updateCustomFieldAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }

  revalidatePath(`/projects/${projectKey}/settings`);
  return {};
}

export async function deleteCustomFieldAction(
  projectKey: string,
  fieldId: string,
): Promise<{ ok: true } | { error: string }> {
  const { userId } = await requireUser();
  try {
    await deleteCustomField(projectKey, fieldId, userId);
    revalidatePath(`/projects/${projectKey}/settings`);
    return { ok: true };
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[deleteCustomFieldAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}

export async function reorderCustomFieldAction(
  projectKey: string,
  fieldId: string,
  direction: "up" | "down",
): Promise<{ ok: true } | { error: string }> {
  const { userId } = await requireUser();
  try {
    await reorderCustomField(projectKey, fieldId, direction, userId);
    revalidatePath(`/projects/${projectKey}/settings`);
    return { ok: true };
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[reorderCustomFieldAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}
```

- [ ] **Step 2: Create the manager component**

Create `src/components/project/CustomFieldsManager.tsx`:

```tsx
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
```

> **Scope note:** editing an existing field's name/options inline is deferred — the `updateCustomFieldAction` and service exist and can be wired to an edit UI later. Add/delete/reorder/required cover the core Settings need for this slice.

- [ ] **Step 3: Wire into the settings page**

In `src/app/(app)/projects/[projectKey]/settings/page.tsx`:

Add the import (after the `EditProjectForm` import, line 6):

```ts
import {
  CustomFieldsManager,
  type CustomFieldRow,
} from "@/components/project/CustomFieldsManager";
```

Before the `return (`, after `const canEdit = roleAtLeast(role, "Manager");` (line 16), add:

```ts
const customFields: CustomFieldRow[] = [...(project.customFields ?? [])]
  .sort((a, b) => a.order - b.order)
  .map((f) => ({
    id: f._id.toString(),
    name: f.name,
    type: f.type,
    required: f.required,
    optionCount: f.options.length,
  }));
```

Add the component after the members `<section>` (after line 51, before the closing `</div>`):

```tsx
<CustomFieldsManager
  projectKey={project.key}
  fields={customFields}
  canEdit={canEdit}
/>
```

- [ ] **Step 4: Verify live**

Ensure the dev server is running (`preview_start` `{name: "peng"}`); log in as demo@peng.local / password123. Navigate to `/projects/PENG/settings`.

- read_console_messages → no errors.
- Add a `select` field "ทีม" with options "หน้าบ้าน" / "หลังบ้าน"; a `text` field "หมายเหตุ" (required); a `checkbox` "เร่งด่วน".
- Confirm they appear in the list with correct type badges; reorder with ↑/↓; delete one and confirm removal.
- Screenshot the populated list as proof.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(app)/projects/[projectKey]/settings/actions.ts" src/components/project/CustomFieldsManager.tsx "src/app/(app)/projects/[projectKey]/settings/page.tsx"
git commit -m "feat(custom-fields): จัดการฟิลด์กำหนดเองในหน้าตั้งค่าโปรเจกต์"
```

---

# PHASE 3 — New-issue form + issue detail inline edit

## Task 5: Shared input renderer + new-issue form + create action

**Files:**

- Modify: `src/components/issue/types.ts`
- Create: `src/components/issue/CustomFieldInputs.tsx`
- Modify: `src/app/(app)/projects/[projectKey]/issues/new/page.tsx`
- Modify: `src/components/issue/NewIssueForm.tsx`
- Modify: `src/app/(app)/projects/[projectKey]/issues/actions.ts`

**Interfaces:**

- Consumes: `CustomFieldType`.
- Produces:
  - `CustomFieldView { id; name; type: CustomFieldType; required: boolean; options: { id: string; label: string }[] }` in `types.ts`.
  - `CustomFieldInputs({ fields, values?, disabled?, fieldErrors? })` React component. Input `name` is `cf_<id>`. Checkbox renders a hidden `cf_<id>=false` mirror so unchecked submits `false`.
  - `parseCustomFields(formData, defs): Record<string, unknown> | undefined` in `issues/actions.ts`.

- [ ] **Step 1: Add the `CustomFieldView` type**

In `src/components/issue/types.ts`, append:

```ts
import type { CustomFieldType } from "@/lib/constants";

export interface CustomFieldView {
  id: string;
  name: string;
  type: CustomFieldType;
  required: boolean;
  options: { id: string; label: string }[];
}
```

- [ ] **Step 2: Create the shared input renderer**

Create `src/components/issue/CustomFieldInputs.tsx`:

```tsx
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
                defaultValue={typeof v === "string" ? v.slice(0, 10) : ""}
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
```

- [ ] **Step 3: Pass defs from the new-issue page**

In `src/app/(app)/projects/[projectKey]/issues/new/page.tsx`:

Add the import (after the `NewIssueForm` import, line 11):

```ts
import type { CustomFieldView } from "@/components/issue/types";
```

After the `issueTypes` mapping (after line 38), add:

```ts
const customFields: CustomFieldView[] = [...(project.customFields ?? [])]
  .sort((a, b) => a.order - b.order)
  .map((f) => ({
    id: f._id.toString(),
    name: f.name,
    type: f.type,
    required: f.required,
    options: f.options.map((o) => ({ id: o._id.toString(), label: o.label })),
  }));
```

Add the prop to `<NewIssueForm>` (after `parents={parents}`, line 55):

```tsx
customFields = { customFields };
```

- [ ] **Step 4: Render inputs in the new-issue form**

In `src/components/issue/NewIssueForm.tsx`:

Update the imports on lines 8-9 to:

```ts
import { RichTextEditor } from "@/components/editor/RichTextEditor";
import { CustomFieldInputs } from "./CustomFieldInputs";
import type { IssueTypeOption, PickerOption, CustomFieldView } from "./types";
```

Add `customFields` to the props destructure and type (lines 15-25):

```tsx
export function NewIssueForm({
  projectKey,
  issueTypes,
  members,
  parents,
  customFields,
}: {
  projectKey: string;
  issueTypes: IssueTypeOption[];
  members: PickerOption[];
  parents: PickerOption[];
  customFields: CustomFieldView[];
}) {
```

Add the renderer just before the submit button (before line 143's `<button type="submit"`):

```tsx
<CustomFieldInputs fields={customFields} fieldErrors={state.fieldErrors} />
```

- [ ] **Step 5: Parse `cf_*` in the create action**

In `src/app/(app)/projects/[projectKey]/issues/actions.ts`:

Add the import for the project loader (merge with existing service imports near the top):

```ts
import { getProjectForUser } from "@/server/services/project.service";
import type { ICustomFieldDef } from "@/server/models";
```

Add this helper after `parseLabels` (after line 41):

```ts
/** ประกอบค่า custom field จาก FormData (ต้องรู้ชนิดจาก def) */
function parseCustomFields(
  formData: FormData,
  defs: ICustomFieldDef[],
): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  for (const f of defs) {
    const id = f._id.toString();
    const key = `cf_${id}`;
    if (f.type === "multiselect") {
      const vals = formData
        .getAll(key)
        .filter((v): v is string => typeof v === "string" && v.trim() !== "")
        .map((v) => v.trim());
      if (vals.length) out[id] = vals;
    } else if (f.type === "checkbox") {
      // hidden mirror + checkbox → เอาค่าท้ายสุด
      const all = formData
        .getAll(key)
        .filter((v): v is string => typeof v === "string");
      const last = all[all.length - 1];
      out[id] = last === "true" || last === "on";
    } else {
      const v = formData.get(key);
      if (typeof v === "string" && v.trim() !== "") out[id] = v.trim();
    }
  }
  return Object.keys(out).length ? out : undefined;
}
```

Rewrite `createIssueAction` (lines 43-78) to load defs and include customFields:

```ts
export async function createIssueAction(
  projectKey: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId } = await requireUser();

  const sp = str(formData, "storyPoints");
  let createdKey: string;
  try {
    const { project } = await getProjectForUser(projectKey, userId);
    const input = {
      typeId: str(formData, "typeId"),
      summary: str(formData, "summary"),
      description: str(formData, "description"),
      priority: str(formData, "priority"),
      parentId: str(formData, "parentId"),
      assigneeId: str(formData, "assigneeId"),
      storyPoints: sp !== undefined ? Number(sp) : undefined,
      labels: parseLabels(formData),
      customFields: parseCustomFields(formData, project.customFields ?? []),
    };
    const issue = await createIssue(projectKey, input, userId);
    createdKey = issue.key;
  } catch (err) {
    if (isAppError(err)) {
      return {
        error: err.message,
        fieldErrors: err.field ? { [err.field]: err.message } : undefined,
      };
    }
    console.error("[createIssueAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }

  redirect(`/projects/${projectKey}/issues/${createdKey}`);
}
```

- [ ] **Step 6: Typecheck + verify live**

Run: `npm run typecheck`
Expected: no errors.

Live (dev server running, logged in as demo): go to `/projects/PENG/issues/new`.

- The custom fields defined in Task 4 render below labels.
- Submit with the required "หมายเหตุ" empty → the form shows the field error (`customFields.<id>`), issue not created.
- Fill it, pick a select option, tick the checkbox → create succeeds and redirects to the detail page.
- read_console_messages → no errors. Screenshot the form with custom fields as proof.

- [ ] **Step 7: Commit**

```bash
git add src/components/issue/types.ts src/components/issue/CustomFieldInputs.tsx "src/app/(app)/projects/[projectKey]/issues/new/page.tsx" src/components/issue/NewIssueForm.tsx "src/app/(app)/projects/[projectKey]/issues/actions.ts"
git commit -m "feat(custom-fields): กรอกค่าฟิลด์กำหนดเองในฟอร์มสร้าง issue"
```

---

## Task 6: Issue detail inline edit for custom fields

**Files:**

- Modify: `src/app/(app)/projects/[projectKey]/issues/[issueKey]/page.tsx`
- Modify: `src/components/issue/EditIssueForm.tsx`
- Modify: `src/app/(app)/projects/[projectKey]/issues/actions.ts`

**Interfaces:**

- Consumes: `CustomFieldView`, `CustomFieldInputs`, `parseCustomFields` (Task 5).
- Produces: `EditIssueForm` gains `customFields: CustomFieldView[]` + `customFieldValues: Record<string, unknown>` props; `updateIssueAction` sends parsed `cf_*` values.

- [ ] **Step 1: Pass defs + current values from the detail page**

In `src/app/(app)/projects/[projectKey]/issues/[issueKey]/page.tsx`:

Add the import (after the `EditIssueForm` import, line 17):

```ts
import type { CustomFieldView } from "@/components/issue/types";
```

After the `dueDateStr` computation (after line 60), add:

```ts
const customFields: CustomFieldView[] = [...(project.customFields ?? [])]
  .sort((a, b) => a.order - b.order)
  .map((f) => ({
    id: f._id.toString(),
    name: f.name,
    type: f.type,
    required: f.required,
    options: f.options.map((o) => ({ id: o._id.toString(), label: o.label })),
  }));
```

Add the two props to `<EditIssueForm>` (after `canEdit={canEdit}`, line 103):

```tsx
        customFields={customFields}
        customFieldValues={issue.customFields ?? {}}
```

- [ ] **Step 2: Render inputs in the edit form**

In `src/components/issue/EditIssueForm.tsx`:

Update the imports (lines 10-11) to:

```ts
import { WatchersPanel } from "./WatchersPanel";
import { CustomFieldInputs } from "./CustomFieldInputs";
import type { PickerOption, CustomFieldView } from "./types";
```

Add the two props to the destructure (after `canEdit,` line 46) and the type block (after `canEdit: boolean;` line 65):

Props destructure:

```tsx
  canEdit,
  customFields,
  customFieldValues,
  children,
```

Type block:

```tsx
  canEdit: boolean;
  customFields: CustomFieldView[];
  customFieldValues: Record<string, unknown>;
  children?: ReactNode;
```

Render the inputs inside the info `<form>`, just before the submit button block (before line 208's `{canEdit ? (`):

```tsx
<CustomFieldInputs
  fields={customFields}
  values={customFieldValues}
  disabled={!canEdit}
  fieldErrors={state.fieldErrors}
/>
```

- [ ] **Step 3: Send `cf_*` from the update action**

In `src/app/(app)/projects/[projectKey]/issues/actions.ts`, rewrite `updateIssueAction` (lines 80-116) to load defs and include customFields:

```ts
export async function updateIssueAction(
  projectKey: string,
  issueKey: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId } = await requireUser();

  const sp = str(formData, "storyPoints");
  try {
    const { project } = await getProjectForUser(projectKey, userId);
    const input = {
      summary: str(formData, "summary"),
      description: str(formData, "description"),
      priority: str(formData, "priority"),
      assigneeId: str(formData, "assigneeId") ?? null,
      storyPoints: sp !== undefined ? Number(sp) : null,
      labels: parseLabels(formData),
      startDate: str(formData, "startDate") ?? null,
      dueDate: str(formData, "dueDate") ?? null,
      customFields: parseCustomFields(formData, project.customFields ?? []),
      version: Number(formData.get("version")),
    };
    await updateIssue(issueKey, input, userId);
  } catch (err) {
    if (isAppError(err)) {
      return {
        error: err.message,
        fieldErrors: err.field ? { [err.field]: err.message } : undefined,
      };
    }
    console.error("[updateIssueAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }

  redirect(`/projects/${projectKey}/issues/${issueKey}`);
}
```

- [ ] **Step 4: Typecheck + verify live**

Run: `npm run typecheck`
Expected: no errors.

Live (logged in as demo): open the issue created in Task 5.

- Custom fields render in the right-hand info panel with their saved values (select shows the chosen option, checkbox reflects state).
- Change the select, untick the checkbox, save → redirect back; values persist across reload.
- Scroll the activity/discussion section → each changed custom field logged an "updated" entry using the field's **name** and readable labels (e.g. `ทีม: หน้าบ้าน → หลังบ้าน`).
- read_console_messages → no errors. Screenshot the panel + an activity entry as proof.

> If saved values do NOT persist, the Issue schema's Mixed path is likely stale — restart the dev server (model-cache gotcha) and retry.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(app)/projects/[projectKey]/issues/[issueKey]/page.tsx" src/components/issue/EditIssueForm.tsx "src/app/(app)/projects/[projectKey]/issues/actions.ts"
git commit -m "feat(custom-fields): แก้ค่าฟิลด์กำหนดเอง inline บนหน้ารายละเอียด issue"
```

---

# PHASE 4 — `/search` filter

## Task 7: Extend search service with custom-field filters

**Files:**

- Modify: `src/server/services/search.service.ts`
- Modify: `src/app/(app)/search/page.tsx`

**Interfaces:**

- Produces:
  - `SearchFilterOptions.customFields: CustomFieldFilterOption[]` where `CustomFieldFilterOption { id; name; projectKey; type: "select"|"multiselect"|"checkbox"; options: { value: string; label: string }[] }`.
  - `AdvancedSearchFilters.customFieldFilters?: Record<string, string[]>` (key = field-def id).
  - `advancedSearchIssues` applies each as `customFields.<id>: { $in: [...] }` (checkbox values coerced to booleans), ANDed with the other categories.

- [ ] **Step 1: Add the filter-option type + extend `getSearchFilterOptions`**

In `src/server/services/search.service.ts`:

Add the exported type after `SearchFilterOptions` (after line 128):

```ts
/** ฟิลด์กำหนดเองที่กรองได้ (discrete) — รวมข้ามโปรเจกต์ที่ user เป็นสมาชิก */
export interface CustomFieldFilterOption {
  id: string;
  name: string;
  projectKey: string;
  type: "select" | "multiselect" | "checkbox";
  options: { value: string; label: string }[];
}
```

Add `customFields` to the `SearchFilterOptions` interface (inside it, after `labels: string[];` line 127):

```ts
  customFields: CustomFieldFilterOption[];
```

Extend `memberProjects`'s projection to include `customFields` — change the `.select(...)` on line 141 from:

```ts
    .select("key name issueTypes members")
```

to:

```ts
    .select("key name issueTypes members customFields")
```

Update the `ProjectScoped` type (line 130-133) to include `customFields`:

```ts
type ProjectScoped = Pick<
  IProject,
  "_id" | "key" | "name" | "issueTypes" | "members" | "customFields"
>;
```

In `getSearchFilterOptions`, the early-return empty case (line 262-264) must include the new key:

```ts
if (projects.length === 0) {
  return { projects: [], members: [], labels: [], customFields: [] };
}
```

Before the final `return {` (line 292), build the filterable list:

```ts
const FILTERABLE = new Set(["select", "multiselect", "checkbox"]);
const customFields: CustomFieldFilterOption[] = projects.flatMap((p) =>
  [...(p.customFields ?? [])]
    .filter((f) => FILTERABLE.has(f.type))
    .sort((a, b) => a.order - b.order)
    .map((f) => ({
      id: f._id.toString(),
      name: f.name,
      projectKey: p.key,
      type: f.type as "select" | "multiselect" | "checkbox",
      options:
        f.type === "checkbox"
          ? [
              { value: "true", label: "ใช่" },
              { value: "false", label: "ไม่ใช่" },
            ]
          : f.options.map((o) => ({
              value: o._id.toString(),
              label: o.label,
            })),
    })),
);
```

Add `customFields,` to the final returned object (after `labels,` line 297):

```ts
    customFields,
```

- [ ] **Step 2: Add `customFieldFilters` to advanced search**

In `AdvancedSearchFilters` (after `labels?: string[];` line 98):

```ts
  /** key = field-def id, value = option ids (หรือ "true"/"false" สำหรับ checkbox) */
  customFieldFilters?: Record<string, string[]>;
```

In `advancedSearchIssues`, after the `labels` filter block (after line 187), add:

```ts
if (filters.customFieldFilters) {
  // รู้ชนิดฟิลด์จาก def ของโปรเจกต์ในสโคป (checkbox → boolean, อื่น → option id)
  const defById = new Map(
    scoped.flatMap((p) =>
      (p.customFields ?? []).map((f) => [f._id.toString(), f]),
    ),
  );
  for (const [fieldId, rawValues] of Object.entries(
    filters.customFieldFilters,
  )) {
    if (!rawValues.length) continue;
    const def = defById.get(fieldId);
    if (!def) continue;
    const values =
      def.type === "checkbox" ? rawValues.map((v) => v === "true") : rawValues;
    query[`customFields.${fieldId}`] = { $in: values };
  }
}
```

- [ ] **Step 3: Parse `cf_*` params in the search page**

In `src/app/(app)/search/page.tsx`, before building `filters` (before line 39), add:

```ts
const customFieldFilters: Record<string, string[]> = {};
for (const [k, v] of Object.entries(sp)) {
  if (!k.startsWith("cf_")) continue;
  const vals = toList(v);
  if (vals.length) customFieldFilters[k.slice(3)] = vals;
}
```

Add it to the `filters` object (after `labels: toList(sp.label),` line 49):

```ts
    customFieldFilters,
```

- [ ] **Step 4: Typecheck**

Run: `npm run typecheck`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/server/services/search.service.ts "src/app/(app)/search/page.tsx"
git commit -m "feat(search): กรองด้วยฟิลด์กำหนดเอง (select/multiselect/checkbox)"
```

---

## Task 8: SearchClient — render a FilterMenu per custom field

**Files:**

- Modify: `src/components/search/SearchClient.tsx`

**Interfaces:**

- Consumes: `SearchFilterOptions.customFields` (Task 7).
- Produces: one `FilterMenu` per filterable custom field; URL encoding `cf_<id>=a,b`; echo/back-forward reconciliation extended to custom-field state.

- [ ] **Step 1: Thread custom-field state through `canonicalParams`**

In `src/components/search/SearchClient.tsx`:

Extend `canonicalParams` (lines 46-66) to accept + serialize a `cf` map. Replace the function with:

```ts
function canonicalParams(
  q: string,
  project: Set<string>,
  status: Set<string>,
  priority: Set<string>,
  assignee: Set<string>,
  label: Set<string>,
  cf: Map<string, Set<string>>,
): string {
  const p = new URLSearchParams();
  const t = q.trim();
  if (t) p.set("q", t);
  const add = (k: string, s: Set<string>) => {
    if (s.size) p.set(k, [...s].sort().join(","));
  };
  add("project", project);
  add("status", status);
  add("assignee", assignee);
  add("priority", priority);
  add("label", label);
  // custom fields — เรียง key คงที่เพื่อให้ canonical เทียบ echo ได้
  for (const id of [...cf.keys()].sort()) add(`cf_${id}`, cf.get(id)!);
  return p.toString();
}
```

- [ ] **Step 2: Add helpers to read/compare the incoming custom-field filters**

Add this helper above the `SearchClient` component (before line 189):

```ts
/** สร้าง Map<fieldId, Set<values>> จาก initialFilters.customFieldFilters */
function cfMapFrom(
  src: Record<string, string[]> | undefined,
): Map<string, Set<string>> {
  return new Map(
    Object.entries(src ?? {}).map(([id, vals]) => [id, new Set(vals)]),
  );
}

/** Map → Record สำหรับส่งเทียบ/สร้าง filter */
function cfRecord(cf: Map<string, Set<string>>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [id, set] of cf) if (set.size) out[id] = [...set];
  return out;
}
```

- [ ] **Step 3: Add custom-field state + wire the URL effects**

Inside `SearchClient`, after the `label` state (after line 213), add:

```ts
const [cf, setCf] = useState<Map<string, Set<string>>>(
  cfMapFrom(initialFilters.customFieldFilters),
);
```

Update the `lastPushed` initializer (lines 217-219) to pass `cf`:

```ts
const lastPushed = useRef(
  canonicalParams(q, project, status, priority, assignee, label, cf),
);
```

Update the write-back effect (lines 222-232) — replace with:

```ts
useEffect(() => {
  const qs = canonicalParams(q, project, status, priority, assignee, label, cf);
  if (qs === lastPushed.current) return;
  const t = setTimeout(() => {
    lastPushed.current = qs;
    startTransition(() => {
      router.push(qs ? `/search?${qs}` : "/search", { scroll: false });
    });
  }, 250);
  return () => clearTimeout(t);
}, [q, project, status, priority, assignee, label, cf, router]);
```

Update the incoming-URL effect (lines 235-252) — replace with:

```ts
useEffect(() => {
  const incomingCf = cfMapFrom(initialFilters.customFieldFilters);
  const incoming = canonicalParams(
    initialFilters.q ?? "",
    new Set(initialFilters.projectKeys),
    new Set(initialFilters.statusCategories),
    new Set(initialFilters.priorities),
    new Set(initialFilters.assigneeIds),
    new Set(initialFilters.labels),
    incomingCf,
  );
  if (incoming === lastPushed.current) return;
  lastPushed.current = incoming;
  setQ(initialFilters.q ?? "");
  setProject(new Set(initialFilters.projectKeys));
  setStatus(new Set(initialFilters.statusCategories));
  setPriority(new Set(initialFilters.priorities));
  setAssignee(new Set(initialFilters.assigneeIds));
  setLabel(new Set(initialFilters.labels));
  setCf(incomingCf);
}, [initialFilters]);
```

- [ ] **Step 4: Add a per-field toggle + include CF in active count/clear**

After the `toggle` helper (after line 262), add a custom-field toggle:

```ts
const toggleCf = (fieldId: string) => (value: string) =>
  setCf((prev) => {
    const next = new Map(prev);
    const set = new Set(next.get(fieldId));
    if (set.has(value)) set.delete(value);
    else set.add(value);
    if (set.size) next.set(fieldId, set);
    else next.delete(fieldId);
    return next;
  });
```

Update `activeCount` (lines 264-265) to include custom fields:

```ts
const cfCount = [...cf.values()].reduce((n, s) => n + s.size, 0);
const activeCount =
  project.size +
  status.size +
  priority.size +
  assignee.size +
  label.size +
  cfCount;
```

Add a reset in `clearAll` (after `setLabel(new Set());` line 274):

```ts
setCf(new Map());
```

- [ ] **Step 5: Render a FilterMenu per custom field**

After the label `<FilterMenu>` (after line 378, before the `{hasFilters && (` clear button) add:

```tsx
{
  options.customFields.map((f) => (
    <FilterMenu
      key={f.id}
      label={f.name}
      options={f.options.map((o) => ({
        value: o.value,
        label: o.label,
      }))}
      selected={cf.get(f.id) ?? new Set()}
      onToggle={toggleCf(f.id)}
    />
  ));
}
```

- [ ] **Step 6: Typecheck + verify live**

Run: `npm run typecheck`
Expected: no errors.

Run: `npm run lint`
Expected: no errors.

Live (logged in as demo): navigate to `/search`.

- A FilterMenu appears for each filterable custom field ("ทีม", "เร่งด่วน").
- Select an option in "ทีม" → the URL gains `cf_<id>=<optionId>`, results narrow to issues with that value, and the count badge shows.
- Reload the URL directly → the filter is still applied and selected (echo reconciliation works).
- "ล้างตัวกรอง" clears custom-field menus too.
- read_console_messages → no errors. Screenshot the filter bar with an active custom-field filter as proof.

- [ ] **Step 7: Run the full unit suite + commit**

Run: `npm test`
Expected: PASS (all green, unchanged count from Phase 1 + the custom-fields tests).

```bash
git add src/components/search/SearchClient.tsx
git commit -m "feat(search): ตัวกรองฟิลด์กำหนดเองในหน้า /search (UI + URL)"
```

---

## Self-Review

**Spec coverage** (spec `2026-07-17-custom-fields-design.md`):

- §1.1 `Project.customFields[]` embedded → Task 2 Step 1. ✅
- §1.2 `Issue.customFields` Mixed, store option `_id` → Task 2 Step 2 + Task 1 coercion. ✅
- model-cache restart warning → Task 2 Step 6, Task 6 Step 4 note. ✅
- §2 zod passthrough + `validateCustomFields(partial)` (required semantics, coercion, select/multiselect id check, strip unknown, `customFields.<id>` error) → Task 1 + Task 2 Steps 3-5. ✅
- §2 type immutable after creation → Task 3 (`updateCustomFieldSchema` omits `type`). ✅
- §3.1 Settings `CustomFieldsManager`, Manager+, `custom-field.service.ts`, actions → Tasks 3-4. ✅
- §3.2 new-issue form inputs per type + required client mirror (`*`) → Task 5. ✅
- §3.3 detail inline edit + per-field activity log by field name → Task 6 + Task 2 Step 5. ✅
- §3.4 `/search` filter for select/multiselect/checkbox, `getSearchFilterOptions` returns defs, `customFieldFilters`, `customFields.<id>:{$in}`, `cf_<id>=a,b` URL → Tasks 7-8. ✅
- §4 testing: unit `validateCustomFields` per type/required/bad option/strip → Task 1 tests. ✅ (Service/search covered by live verification — repo has no DB test harness.)
- §6 edge cases: delete → orphan (read skipped via `formatCustomFieldValue`/def lookup); rename option safe (id stored); type change disallowed. ✅

**Placeholder scan:** No TBD/TODO; every code step shows complete code. ✅

**Type consistency:** `validateCustomFields`/`formatCustomFieldValue` signatures match across Tasks 1/2. `CustomFieldView` (id/name/type/required/options[{id,label}]) consistent across Tasks 5/6. `parseCustomFields(formData, defs)` defined in Task 5, reused in Task 6. `CustomFieldFilterOption`/`customFieldFilters` consistent across Tasks 7/8. `canonicalParams` extra `cf` arg applied at every call site in Task 8. ✅

**Deferred (not in scope, matches spec):** text/number/date range filtering in `/search`; inline edit of an existing field's name/options in Settings (service + action exist, UI later).

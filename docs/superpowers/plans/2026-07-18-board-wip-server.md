# WIP limit ฝั่ง server (เตือนอย่างเดียว) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ย้าย WIP limit ต่อคอลัมน์จาก localStorage → เก็บใน DB (shared ทั้งทีม) แบบ Jira team-managed, เตือนอย่างเดียว, ตั้งค่าได้เฉพาะ Manager+

**Architecture:** เพิ่มฟิลด์ `wipLimit` ใน `board.columns[]` → service `setBoardColumnWipLimit` (guard Manager+) → server action → BoardClient อ่าน `col.wipLimit` จาก server แทน localStorage และ gate ปุ่มตั้งค่าด้วย `canManageColumns`. ตรรกะ normalize แยกเป็น pure helper `@/lib/wip` เพื่อ unit test โดยไม่ดึง mongoose.

**Tech Stack:** Next.js 16 App Router, React 19, Mongoose, server actions + `revalidatePath` + `router.refresh()`, Vitest (unit)

## Global Constraints

- **เตือนอย่างเดียว (warn-only):** ห้ามบล็อกการลาก/สร้างการ์ดเข้าคอลัมน์ที่เต็ม — ห้ามแตะ `transitionIssue` / DnD logic
- ตั้ง/ล้าง WIP limit จำกัดสิทธิ์ **Manager+** เท่านั้น (ใช้ guard `project:updateSettings` เดิม / prop `canManageColumns` ฝั่ง client)
- `wipLimit` = จำนวนเต็มบวกเท่านั้น; null/≤0/ไม่ใช่จำนวนเต็ม = "ไม่จำกัด"
- คอมมิตภาษาไทย conventional, บรรทัด body ≤ 100 อักษร, ปิดท้าย `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`
- อย่าแก้ dev server ของโปรเจกต์อื่น (พอร์ต 3000); Peng อยู่พอร์ต 3100
- ⚠️ `wipLimit` เป็น schema path ใหม่ → ต้อง **restart dev server** ก่อนทดสอบการเขียนจริง ไม่งั้น write หายเงียบ

---

### Task 1: Backend — schema field, pure helper, service, DTO

**Files:**

- Create: `src/lib/wip.ts`
- Create: `tests/unit/wip-limit.test.ts`
- Modify: `src/server/models/board.model.ts:7-12` (interface) และ `:24-28` (schema)
- Modify: `src/server/services/board.service.ts` (import, `BoardColumnView`, map ใน `getBoardForProject`, ฟังก์ชันใหม่ท้ายไฟล์)

**Interfaces:**

- Produces:
  - `normalizeWipLimit(limit: number | null): number | null` (จาก `@/lib/wip`)
  - `setBoardColumnWipLimit(projectKey: string, columnId: string, limit: number | null, userId: string): Promise<void>` (จาก `board.service`)
  - `BoardColumnView.wipLimit: number | null` (ฟิลด์ใหม่บน DTO ที่ `getBoardForProject` คืน)

- [ ] **Step 1: เขียนเทสต์ที่ยังไม่ผ่าน** — `tests/unit/wip-limit.test.ts`

```ts
import { describe, it, expect } from "vitest";
import { normalizeWipLimit } from "@/lib/wip";

describe("normalizeWipLimit", () => {
  it("คืนค่าเดิมเมื่อเป็นจำนวนเต็มบวก", () => {
    expect(normalizeWipLimit(5)).toBe(5);
    expect(normalizeWipLimit(1)).toBe(1);
  });

  it("คืน null เมื่อไม่ได้ตั้งลิมิต (null)", () => {
    expect(normalizeWipLimit(null)).toBeNull();
  });

  it("คืน null เมื่อ <= 0", () => {
    expect(normalizeWipLimit(0)).toBeNull();
    expect(normalizeWipLimit(-3)).toBeNull();
  });

  it("คืน null เมื่อไม่ใช่จำนวนเต็ม", () => {
    expect(normalizeWipLimit(2.5)).toBeNull();
  });
});
```

- [ ] **Step 2: รันเทสต์ให้เห็นว่า fail**

Run: `npm run test -- wip-limit`
Expected: FAIL — resolve ไม่เจอ `@/lib/wip` (module ยังไม่มี)

- [ ] **Step 3: สร้าง pure helper** — `src/lib/wip.ts`

```ts
/** normalize ค่า WIP limit: เก็บเฉพาะจำนวนเต็มบวก, ไม่งั้นถือว่า "ไม่จำกัด" (null) */
export function normalizeWipLimit(limit: number | null): number | null {
  if (limit == null || !Number.isInteger(limit) || limit <= 0) return null;
  return limit;
}
```

- [ ] **Step 4: รันเทสต์ให้ผ่าน**

Run: `npm run test -- wip-limit`
Expected: PASS (4 เทสต์)

- [ ] **Step 5: เพิ่มฟิลด์ `wipLimit` ใน model** — `src/server/models/board.model.ts`

แก้ `IBoardColumn` (บรรทัด 7-12) เพิ่มบรรทัด `wipLimit?: number;`:

```ts
export interface IBoardColumn {
  _id: Types.ObjectId;
  name: string;
  statusIds: Types.ObjectId[];
  order: number;
  wipLimit?: number;
}
```

แก้ `boardColumnSchema` (บรรทัด 24-28) เพิ่มบรรทัด `wipLimit`:

```ts
const boardColumnSchema = new Schema<IBoardColumn>({
  name: { type: String, required: true, trim: true },
  statusIds: { type: [Schema.Types.ObjectId], default: [] },
  order: { type: Number, required: true },
  wipLimit: { type: Number },
});
```

- [ ] **Step 6: เพิ่ม `wipLimit` เข้า DTO + map** — `src/server/services/board.service.ts`

เพิ่ม import ไว้ใกล้ import อื่นด้านบนไฟล์:

```ts
import { normalizeWipLimit } from "@/lib/wip";
```

แก้ `BoardColumnView` (บรรทัด 70-76) เพิ่มฟิลด์ `wipLimit`:

```ts
export interface BoardColumnView {
  _id: string;
  name: string;
  statusIds: string[];
  order: number;
  wipLimit: number | null;
  cards: BoardCard[];
}
```

แก้ map ใน `getBoardForProject` (บรรทัด 139-145) เพิ่ม `wipLimit`:

```ts
    .map((col) => ({
      _id: col._id.toString(),
      name: col.name,
      statusIds: col.statusIds.map((s) => s.toString()),
      order: col.order,
      wipLimit: col.wipLimit ?? null,
      cards: cardsByColumn.get(col._id.toString()) ?? [],
    }));
```

- [ ] **Step 7: เพิ่มฟังก์ชัน service** — ต่อท้าย `src/server/services/board.service.ts` (หลัง `moveBoardColumn`)

```ts
/**
 * ตั้ง/ล้าง WIP limit ต่อคอลัมน์ (เตือนอย่างเดียว — ไม่บล็อกการลากการ์ด).
 * limit จำนวนเต็มบวก → เก็บ; null/≤0/ไม่ใช่จำนวนเต็ม → ล้าง (ไม่จำกัด).
 */
export async function setBoardColumnWipLimit(
  projectKey: string,
  columnId: string,
  limit: number | null,
  userId: string,
): Promise<void> {
  const project = await loadForManage(projectKey, userId);
  const board = await getOrCreateBoard(project);
  const col = board.columns.find((c) => c._id.toString() === columnId);
  if (!col) throw errors.notFound("ไม่พบคอลัมน์ที่ต้องการตั้งลิมิต");

  const normalized = normalizeWipLimit(limit);
  await connectDB();
  await Board.updateOne(
    { projectId: project._id, "columns._id": new Types.ObjectId(columnId) },
    normalized != null
      ? { $set: { "columns.$.wipLimit": normalized } }
      : { $unset: { "columns.$.wipLimit": "" } },
  );
}
```

- [ ] **Step 8: typecheck + รันเทสต์ทั้งหมด**

Run: `npm run test`
Expected: PASS ทั้งหมด (รวมเทสต์ใหม่ 4 อัน) — ไม่มี type error

หมายเหตุ: ถ้าโปรเจกต์มีสคริปต์ typecheck แยก (`npm run typecheck` / `tsc --noEmit`) ให้รันด้วย และต้องผ่าน

- [ ] **Step 9: commit**

```bash
git add src/lib/wip.ts tests/unit/wip-limit.test.ts src/server/models/board.model.ts src/server/services/board.service.ts
git commit -m "feat(board): เก็บ WIP limit ต่อคอลัมน์ใน DB + service ตั้ง/ล้างลิมิต

- เพิ่มฟิลด์ wipLimit ใน board.columns (schema path ใหม่)
- setBoardColumnWipLimit guard Manager+ เตือนอย่างเดียว
- pure helper normalizeWipLimit + unit test

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 2: Server action + Frontend — อ่านจาก server, gate สิทธิ์, ลบ localStorage

**Files:**

- Modify: `src/app/(app)/projects/[projectKey]/board/actions.ts` (import + action ใหม่)
- Modify: `src/components/board/BoardClient.tsx` (import, `BoardColumn` interface, ลบ localStorage WIP, rewrite `setWipLimit`, `WipBadge` gate, จุด render)

**Interfaces:**

- Consumes: `setBoardColumnWipLimit` (Task 1), `BoardColumnView.wipLimit` (Task 1)
- Produces: `setColumnWipLimitAction(projectKey, columnId, limit): Promise<{ ok: true } | { error: string }>`

- [ ] **Step 1: เพิ่ม server action** — `src/app/(app)/projects/[projectKey]/board/actions.ts`

เพิ่ม `setBoardColumnWipLimit` เข้า import จาก board.service (บรรทัด 6-11):

```ts
import {
  addBoardColumn,
  renameBoardColumn,
  deleteBoardColumn,
  moveBoardColumn,
  setBoardColumnWipLimit,
} from "@/server/services/board.service";
```

เพิ่ม action ต่อท้ายไฟล์:

```ts
export async function setColumnWipLimitAction(
  projectKey: string,
  columnId: string,
  limit: number | null,
): Promise<Result> {
  const { userId } = await requireUser();
  try {
    await setBoardColumnWipLimit(projectKey, columnId, limit, userId);
    revalidateBoard(projectKey);
    return { ok: true };
  } catch (err) {
    return toResult(err, "setColumnWipLimitAction");
  }
}
```

- [ ] **Step 2: เพิ่ม `wipLimit` ใน client interface** — `src/components/board/BoardClient.tsx:48-54`

```ts
export interface BoardColumn {
  _id: string;
  name: string;
  statusIds: string[];
  order: number;
  wipLimit: number | null;
  cards: BoardCard[];
}
```

- [ ] **Step 3: เพิ่ม `setColumnWipLimitAction` เข้า import actions** — `src/components/board/BoardClient.tsx` (บล็อก import ที่มี `addColumnAction` ~บรรทัด 23)

เพิ่มบรรทัด `setColumnWipLimitAction,` เข้าไปในรายการ import จาก `./actions` (หรือ path เดิมที่ import `addColumnAction`):

```ts
  addColumnAction,
  renameColumnAction,
  deleteColumnAction,
  moveColumnAction,
  setColumnWipLimitAction,
```

(ให้ตรวจชื่อ import ที่มีอยู่จริงในบล็อกนั้นก่อน แล้วเติม `setColumnWipLimitAction` ต่อ — ไม่ต้องลบตัวเดิม)

- [ ] **Step 4: ลบโค้ด localStorage ของ WIP** — `src/components/board/BoardClient.tsx`

ลบ `wipStoreKey` (บรรทัด 105):

```ts
const wipStoreKey = (projectKey: string) => `peng:board:${projectKey}:wip`;
```

ลบฟังก์ชัน `loadWip` ทั้งก้อน (บรรทัด 113-127):

```ts
function loadWip(projectKey: string): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(wipStoreKey(projectKey));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "number" && Number.isFinite(v) && v > 0) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}
```

- [ ] **Step 5: ลบ `wip` state + ปรับ effect + rewrite `setWipLimit`** — `src/components/board/BoardClient.tsx`

แก้คอมเมนต์ + ลบ `wip` state (บรรทัด 1078-1081). จาก:

```ts
// ── swimlane + WIP limit (เก็บใน localStorage) ──
const [swimlane, setSwimlane] = useState<SwimlaneKey>("none");
const [wip, setWip] = useState<Record<string, number>>({});
const [collapsedLanes, setCollapsedLanes] = useState<Set<string>>(new Set());
```

เป็น:

```ts
// ── swimlane (เก็บใน localStorage) ── WIP limit ย้ายไปเก็บฝั่ง server แล้ว
const [swimlane, setSwimlane] = useState<SwimlaneKey>("none");
const [collapsedLanes, setCollapsedLanes] = useState<Set<string>>(new Set());
```

ลบ `setWip(loadWip(projectKey));` ออกจาก effect (บรรทัด 1084-1088). จาก:

```ts
useEffect(() => {
  // eslint-disable-next-line react-hooks/set-state-in-effect
  setSwimlane(loadSwimlane(projectKey));
  setWip(loadWip(projectKey));
}, [projectKey]);
```

เป็น:

```ts
useEffect(() => {
  // eslint-disable-next-line react-hooks/set-state-in-effect
  setSwimlane(loadSwimlane(projectKey));
}, [projectKey]);
```

rewrite `setWipLimit` (บรรทัด 1098-1109) ให้เรียก server action ผ่าน `runColumnAction` เดิม (มี busy + `router.refresh()` + error อยู่แล้ว):

```ts
function setWipLimit(colId: string, limit: number | null) {
  void runColumnAction(() => setColumnWipLimitAction(projectKey, colId, limit));
}
```

- [ ] **Step 6: gate `WipBadge` ด้วย `canEdit`** — `src/components/board/BoardClient.tsx:443-538`

แก้ `WipBadge` ให้รับ prop `canEdit` และแสดงแบบอ่านอย่างเดียว (คงสีแดงเตือน แต่ไม่มี popover) เมื่อ `!canEdit`. แทนที่ทั้งฟังก์ชัน `WipBadge` เดิมด้วย:

```tsx
/** badge นับการ์ด + ตั้งค่า WIP limit (คลิกเพื่อกำหนด/ล้าง) สไตล์ Jira.
 *  canEdit=false → แสดงอย่างเดียว (คงสีแดงเตือน แต่กดตั้งค่าไม่ได้) */
function WipBadge({
  count,
  limit,
  onSet,
  canEdit,
}: {
  count: number;
  limit?: number;
  onSet: (limit: number | null) => void;
  canEdit: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const over = limit != null && count > limit;
  const label = limit != null ? `${count}/${limit}` : count;
  const ariaLabel = `จำนวนการ์ด ${count}${limit != null ? ` จากลิมิต ${limit}` : ""}`;

  // อ่านอย่างเดียว (ไม่ใช่ Manager) — คงสีแดงเตือน แต่ไม่มี popover ตั้งค่า
  if (!canEdit) {
    return (
      <span
        aria-label={ariaLabel}
        className={`rounded-full px-2 text-xs font-medium ${
          over ? "bg-red-500 text-white" : "bg-surface-hover text-muted"
        }`}
      >
        {label}
      </span>
    );
  }

  function openEditor() {
    setDraft(limit ? String(limit) : ""); // เริ่มค่าจากลิมิตปัจจุบันทุกครั้งที่เปิด
    setOpen((o) => !o);
  }

  function save() {
    const n = Number.parseInt(draft, 10);
    onSet(Number.isFinite(n) && n > 0 ? n : null);
    setOpen(false);
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={openEditor}
        title="ตั้งค่าลิมิต WIP"
        aria-label={ariaLabel}
        className={`rounded-full px-2 text-xs font-medium transition-colors ${
          over
            ? "bg-red-500 text-white"
            : "bg-surface-hover text-muted hover:text-foreground"
        }`}
      >
        {label}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-44 rounded-lg border border-border bg-background p-2 shadow-lg">
          <label className="mb-1 block text-[11px] text-muted">
            จำกัดจำนวนงาน (WIP)
          </label>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={1}
              value={draft}
              autoFocus
              placeholder="ไม่จำกัด"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  save();
                }
                if (e.key === "Escape") setOpen(false);
              }}
              className="w-full rounded-md border border-border bg-background px-2 py-1 text-sm outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={save}
              className="rounded-md bg-accent px-2 py-1 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
            >
              ตั้ง
            </button>
          </div>
          {limit != null && (
            <button
              type="button"
              onClick={() => {
                onSet(null);
                setOpen(false);
              }}
              className="mt-1.5 text-[11px] text-muted transition-colors hover:text-foreground"
            >
              ล้างลิมิต
            </button>
          )}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 7: ส่ง `canEdit` เข้า `WipBadge`** — `src/components/board/BoardClient.tsx:683`

ใน `ColumnHeader` (มี `manage?: ColumnManage` ใน scope อยู่แล้ว — มีค่าก็ต่อเมื่อผู้ใช้เป็น Manager+) แก้:

```tsx
<WipBadge count={count} limit={limit} onSet={onSetLimit} />
```

เป็น:

```tsx
<WipBadge count={count} limit={limit} onSet={onSetLimit} canEdit={!!manage} />
```

- [ ] **Step 8: อ่าน `wipLimit` จาก server แทน `wip[...]`** — `src/components/board/BoardClient.tsx` (3 จุด)

จุดที่ 1 (บรรทัด 1769) ใน `<Column>`:

```tsx
                wipLimit={col.wipLimit ?? undefined}
```

(เดิม `wipLimit={wip[col._id]}` — `onSetLimit={(l) => setWipLimit(col._id, l)}` คงไว้เหมือนเดิม)

จุดที่ 2 (บรรทัด 1795) ใน `<ColumnHeader>` โหมด swimlane:

```tsx
                    limit={col.wipLimit ?? undefined}
```

(เดิม `limit={wip[col._id]}` — `onSetLimit` คงไว้เหมือนเดิม)

จุดที่ 3 (บรรทัด 1830) ในลูป lane:

```tsx
const limit = col.wipLimit ?? undefined;
```

(เดิม `const limit = wip[col._id];`)

- [ ] **Step 9: typecheck + รันเทสต์ทั้งหมด**

Run: `npm run test`
Expected: PASS ทั้งหมด

รัน typecheck/lint ถ้ามี (`npm run typecheck` / `npm run lint`) — ต้องไม่มี error, ไม่มี reference ค้างถึง `wip`, `setWip`, `loadWip`, `wipStoreKey` (grep ยืนยัน 0 ผลลัพธ์)

- [ ] **Step 10: Preview verify** (ครอบ guard/DB/สิทธิ์ที่ unit test ไม่ครอบ)

1. **restart dev server ก่อน** (schema path ใหม่ — ไม่งั้น write หายเงียบ): `preview_start { name: "peng" }` (พอร์ต 3100) หรือ restart ตัวที่รันอยู่
2. ล็อกอิน `demo@peng.local` / `password123` → ไปหน้าบอร์ดโปรเจกต์ (Manager)
3. คลิก badge หัวคอลัมน์ → ตั้งลิมิต (เช่น 2) → badge แสดง `n/2`
4. เพิ่ม/ลากการ์ดจนเกินลิมิต → badge + คอลัมน์ **ขึ้นสีแดง** แต่ **ลากเข้าได้สำเร็จ** (warn-only)
5. reload หน้า → ลิมิตยัง persist (มาจาก DB ไม่ใช่ localStorage)
6. ตรวจ console/network ไม่มี error (`read_console_messages`, `read_network_requests`)
7. (ถ้าทำได้) เปิดด้วยผู้ใช้สิทธิ์ต่ำกว่า Manager → badge แสดงอย่างเดียว คลิกแล้วไม่มี popover
8. screenshot ยืนยันคอลัมน์แดงตอนเกินลิมิต

- [ ] **Step 11: commit**

```bash
git add "src/app/(app)/projects/[projectKey]/board/actions.ts" src/components/board/BoardClient.tsx
git commit -m "feat(board): WIP limit อ่านจาก server + gate ตั้งค่าเฉพาะ Manager

- เพิ่ม setColumnWipLimitAction เรียก service ผ่าน runColumnAction เดิม
- BoardClient เลิกใช้ localStorage อ่าน col.wipLimit จาก server
- WipBadge แสดงอย่างเดียวเมื่อไม่ใช่ Manager (คงสีแดงเตือน)

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Self-Review

**Spec coverage:**

- ขอบเขต shared per-column + warn-only + Manager+ → Task 1 (persist/guard) + Task 2 (อ่าน server, gate) ✅
- Data model `wipLimit` → Task 1 Step 5 ✅
- Service `setBoardColumnWipLimit` + DTO → Task 1 Steps 6-7 ✅
- Server action → Task 2 Step 1 ✅
- UI ลบ localStorage / อ่าน server / gate → Task 2 Steps 3-8 ✅
- ไม่แตะ DnD/transition (warn-only) → ไม่มี task แตะ `onDragEnd`/`transitionIssue` ✅
- Back-compat (localStorage เก่าถูกเมิน, คอลัมน์ไม่มี wipLimit = ไม่จำกัด) → `col.wipLimit ?? null`/`?? undefined` ✅
- Testing: pure helper unit test + preview → Task 1 Steps 1-4, Task 2 Step 10 ✅

**Type consistency:**

- `normalizeWipLimit(number|null): number|null` — ใช้ตรงกันใน service + test ✅
- `wipLimit`: schema `number` (optional) → `IBoardColumn.wipLimit?: number` → DTO `number|null` (`?? null`) → client `BoardColumn.wipLimit: number|null` → prop `limit?: number` (`?? undefined`) ✅
- action `setColumnWipLimitAction(...): Promise<Result>` ตรงกับ `runColumnAction` ที่รับ `() => Promise<{ok:true}|{error:string}>` ✅

**Placeholder scan:** ไม่มี TBD/TODO — โค้ดครบทุก step ✅

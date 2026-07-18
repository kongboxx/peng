# WIP limit ฝั่ง server (เตือนอย่างเดียว) — Design

**วันที่:** 2026-07-18
**เป้าหมาย:** ย้าย WIP limit ต่อคอลัมน์จาก localStorage (ต่อเบราว์เซอร์) → เก็บใน DB
ต่อคอลัมน์ ให้ทั้งทีมเห็นตรงกัน แบบ Jira team-managed

## ขอบเขต

- WIP limit เก็บ**ต่อคอลัมน์** ใน `board.columns[]` (shared ทั้งทีม)
- **เตือนอย่างเดียว (warn-only):** คอลัมน์ที่งานเกินลิมิตขึ้นสีแดง (badge + ไฮไลต์คอลัมน์)
  **แต่ยังลาก/สร้างการ์ดเข้าคอลัมน์เต็มได้ ไม่บล็อก** (ตรงพฤติกรรม Jira)
- ตั้ง/ล้างลิมิตจำกัดสิทธิ์ **Manager+** (เท่ากับการจัดการคอลัมน์อื่นในเฟส 1)

## ไม่รวมในงานนี้ (เฟส 2 ที่เหลือ ยกไปทีหลัง)

map หลายสถานะต่อ 1 คอลัมน์, หน้า Settings → Board, แก้ transition graph เอง

## พฤติกรรม

| การกระทำ                           | ผล                                                                     |
| ---------------------------------- | ---------------------------------------------------------------------- |
| **Manager ตั้งลิมิต (เลข > 0)**    | เก็บ `wipLimit` ลงคอลัมน์นั้น, ทุกคนเห็น badge เลขลิมิต                |
| **Manager ล้างลิมิต (null/≤0)**    | ลบ `wipLimit` ออก → คอลัมน์กลับเป็น "ไม่จำกัด"                         |
| **การ์ดในคอลัมน์ > ลิมิต**         | badge + คอลัมน์ขึ้นสีแดงเตือน (client เทียบ `cards.length > wipLimit`) |
| **ลากการ์ดเข้าคอลัมน์ที่เต็มแล้ว** | **สำเร็จ** (warn-only) — ไม่แตะ `transitionIssue`                      |
| **quick-add ในคอลัมน์ที่เต็ม**     | **สำเร็จ** — แค่เห็นสีแดง                                              |
| **ผู้ใช้สิทธิ์ต่ำกว่า Manager**    | เห็น badge อ่านอย่างเดียว (ไม่มี popover ตั้งค่า)                      |

## Data model — `src/server/models/board.model.ts`

เพิ่มฟิลด์เดียวใน `IBoardColumn` + `boardColumnSchema`:

```ts
// IBoardColumn interface
wipLimit?: number;

// boardColumnSchema — optional, ไม่มี default (undefined = ไม่จำกัด)
wipLimit: { type: Number },
```

⚠️ เป็น **schema path ใหม่** → ต้อง **restart dev server** ก่อนเทสต์ ไม่งั้น write หายเงียบ
(gotcha เดิม: Mongoose model cache)

## Service — `src/server/services/board.service.ts`

1. เติมใน `BoardColumnView` interface: `wipLimit: number | null`
2. ใน `getBoardForProject` map คอลัมน์ (จุดที่ map เป็น DTO): เพิ่ม `wipLimit: col.wipLimit ?? null`
3. ฟังก์ชันใหม่:

```ts
async function setBoardColumnWipLimit(
  projectKey: string,
  columnId: string,
  limit: number | null,
  userId: string,
): Promise<void>;
```

- guard สิทธิ์ **Manager+** แบบเดียวกับ add/rename/delete column (`loadForManage` เดิม)
- normalize: `limit` เป็นเลขจำนวนเต็ม > 0 → เก็บ; ไม่งั้น (null / ≤0 / ไม่ใช่จำนวนเต็ม) → ถือว่า "ล้าง"
- เก็บ: `Board.updateOne({ projectId, "columns._id": columnId }, { $set: { "columns.$.wipLimit": n } })`
- ล้าง: `{ $unset: { "columns.$.wipLimit": "" } }`
- ถ้า `matchedCount === 0` → โยน `errors.notFound` (ไม่พบคอลัมน์)

## Server action — `src/app/(app)/projects/[projectKey]/board/actions.ts`

```ts
async function setColumnWipLimitAction(
  projectKey: string,
  columnId: string,
  limit: number | null,
): Promise<{ ok: true } | { error: string }>;
```

`requireUser` → เรียก service → `revalidateBoard()` → คืน `{ ok }` หรือจับ error เป็น `{ error }`
(แพทเทิร์นเดียวกับ action คอลัมน์อื่นในเฟส 1)

## UI — `src/components/board/BoardClient.tsx`

**ลบระบบ localStorage ทิ้ง:**

- `wipStoreKey`, `loadWip`, `wip` state, `setWip`, และตัวเซฟลง localStorage

**อ่านจาก server แทน:**

- ใช้ `col.wipLimit` (จาก DTO) ตรง ๆ ในการ render badge + logic over-limit (`cards.length > wipLimit`)
  — ตรรกะสีแดงเดิมคงไว้
- `setWipLimit` เดิม → เรียก `setColumnWipLimitAction` ผ่าน helper `runColumnAction` เดิม
  (มี busy state + `router.refresh()` + แสดง error อยู่แล้ว)

**Gate สิทธิ์:**

- ส่ง prop `canEdit={canManageColumns}` เข้า `WipBadge`
- Manager+ → กด badge เปิด popover ตั้ง/ล้างลิมิตได้ (UI เดิม)
- คนอื่น → badge แสดงผลอย่างเดียว ไม่มี popover / ไม่มีปุ่มแก้

**ไม่แตะ:** `onDragEnd` (ลากยังโพสต์ transition ปกติ), quick-add — warn-only ไม่ต้องกันอะไรเพิ่ม

## Back-compat

- WIP เก่าใน localStorage ถูกเมิน (ไม่ migrate — Jira-style เริ่ม shared ใหม่)
- คอลัมน์เดิมที่ไม่มี `wipLimit` = ไม่จำกัด (undefined → null ใน DTO)

## Error handling

- service โยน AppError (`forbidden` เมื่อไม่ใช่ Manager, `notFound` เมื่อไม่พบคอลัมน์)
- action จับเป็น `{ error }` → client โชว์ผ่าน `setError` เดิม

## Testing

**Unit test ใหม่** (ไฟล์เทสต์ board.service เดิม) สำหรับ `setBoardColumnWipLimit`:

- ตั้งลิมิตเลขบวก → คอลัมน์มี `wipLimit` ตามค่า
- ล้างด้วย `null` → คอลัมน์ไม่มี `wipLimit`
- `limit ≤ 0` → ถือเป็นล้าง (ไม่มี `wipLimit`)
- ผู้ใช้ที่ไม่ใช่ Manager → โยน forbidden
- `columnId` ไม่มีในบอร์ด → โยน notFound

**Regression:** 76 เทสต์เดิมต้องเขียวทั้งหมด

**Preview (manual):**

- ล็อกอิน Manager → ตั้งลิมิต → เห็น badge; งานเกิน → คอลัมน์แดง; ลากการ์ดเข้าคอลัมน์เต็ม → สำเร็จ
- เปิดด้วย user สิทธิ์ต่ำ → เห็น badge อ่านอย่างเดียว

## ไฟล์ที่แตะ

- `src/server/models/board.model.ts` — เพิ่มฟิลด์ `wipLimit`
- `src/server/services/board.service.ts` — DTO + `setBoardColumnWipLimit`
- `src/app/(app)/projects/[projectKey]/board/actions.ts` — `setColumnWipLimitAction`
- `src/components/board/BoardClient.tsx` — ลบ localStorage, อ่าน server, gate สิทธิ์
- ไฟล์เทสต์ board.service — เทสต์ใหม่

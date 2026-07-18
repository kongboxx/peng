# จัดการคอลัมน์บนบอร์ด (เฟส 1) — Design

**วันที่:** 2026-07-18
**เป้าหมาย:** ให้ผู้ใช้เพิ่ม/เปลี่ยนชื่อ/ลบ/สลับลำดับคอลัมน์บนหน้าบอร์ดได้เอง แบบ Jira
(team-managed) แทนที่จะตายตัวตาม template ตอนสร้างโปรเจกต์

## ขอบเขต

- ผูก **1:1 คอลัมน์ = สถานะ** (เหมือน Jira team-managed default และตรงกับ
  `buildDefaultBoardColumns` เดิม)
- จัดการทุกอย่าง**บนหน้าบอร์ด** ไม่ต้องไปหน้า Settings
- สิทธิ์: เฉพาะ **Manager+** (เท่ากับการแก้ตั้งค่าโปรเจกต์อื่น ๆ)

## ไม่รวมในเฟสนี้ (ยกไปเฟส 2)

map หลายสถานะต่อ 1 คอลัมน์, WIP limit ฝั่ง server, แก้ transition graph เอง,
หน้า Settings → Board

## พฤติกรรม

| การกระทำ                 | ผลกับข้อมูล                                                                                                                                                                       |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **เพิ่มคอลัมน์**         | เพิ่ม `status` (พร้อมหมวด TODO/IN_PROGRESS/DONE) เข้า `workflow.statuses` + สร้าง transition ไป-กลับกับทุกสถานะเดิม (เหมือน `buildWorkflow`) + เพิ่ม `board.columns` ชี้สถานะนั้น |
| **เปลี่ยนชื่อ**          | แก้ทั้งชื่อคอลัมน์และชื่อสถานะที่ผูกอยู่                                                                                                                                          |
| **สลับลำดับ (ซ้าย/ขวา)** | สลับ `order` ของคอลัมน์กับเพื่อนบ้าน                                                                                                                                              |
| **ลบ**                   | เอาคอลัมน์ + สถานะ + transition ที่อ้างสถานะนั้นออก                                                                                                                               |

## กติกากันพัง

- ลบคอลัมน์ที่**ยังมีการ์ด** → **บล็อก** แจ้งให้ย้ายการ์ดออกก่อน (พฤติกรรม Jira)
- ลบคอลัมน์**สุดท้าย**ไม่ได้ (บอร์ดต้องเหลือ ≥ 1 คอลัมน์)
- ชื่อคอลัมน์ห้ามว่าง / ห้ามซ้ำกับคอลัมน์อื่น (ไม่สนตัวพิมพ์)
- ลบสถานะที่เป็นปลายทางของ transition เริ่มต้น (null→) ได้ — การสร้าง issue
  มี fallback ไปสถานะแรกตาม `order` อยู่แล้ว (`issue.service.initialStatus`)

## โครงสร้างไฟล์

- `src/server/services/board.service.ts` — เพิ่ม `addBoardColumn` /
  `renameBoardColumn` / `deleteBoardColumn` / `moveBoardColumn` +
  helper `loadForManage` (guard Manager+)
- `src/app/(app)/projects/[projectKey]/board/actions.ts` — server actions
  หุ้ม service, `revalidatePath` บอร์ด, คืน `{ ok } | { error }`
- `src/components/board/BoardClient.tsx` — UI: ghost column "+ เพิ่มคอลัมน์"
  ท้ายแถว + เมนู "⋯" ต่อหัวคอลัมน์ (เปลี่ยนชื่อ inline / ย้ายซ้าย-ขวา / ลบ);
  หลังสำเร็จเรียก `router.refresh()`
- `src/app/(app)/projects/[projectKey]/board/page.tsx` — ส่ง
  `canManageColumns = roleAtLeast(role, "Manager")`

## เหตุผลเชิงสถาปัตยกรรม

- ใช้ **server action + `router.refresh()`** ไม่ทำ optimistic เพราะโครงสร้าง
  คอลัมน์แก้ไม่บ่อย ความถูกต้อง/กัน desync สำคัญกว่าความลื่นระดับมิลลิวินาที
- `workflow.statuses`, `workflow.transitions`, `board.columns` เป็น schema
  path เดิมทั้งหมด → `$push` ทำงานได้ ไม่ต้อง restart dev server

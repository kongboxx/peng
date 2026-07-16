# แพลนเอง (Peng) — Implementation Plan

### แผนพัฒนา MVP แตกเป็น task พร้อมนำไป develop

> ต่อจาก spec (`02`), architecture (`03`), roadmap/stack (`04`) — เอกสารนี้คือแผนลงมือทำจริง เน้น **MVP เฟส 1** แตกเป็น milestone + task เท่าที่จำเป็น
> วันที่: 16 ก.ค. 2026 | ขอบเขต: MVP (Auth → Project → Issue → Board → Workflow → Backlog/Sprint → Collaboration)

---

## 0. วิธีใช้แผนนี้

- ทำเรียงตาม milestone **M0 → M6** (มี dependency ตามลำดับ)
- แต่ละ task มี: **DoD (Definition of Done)** + map กลับ **FR/US** ใน spec + ขนาดคร่าว (S≈½วัน, M≈1-2วัน, L≈3-5วัน)
- "เท่าที่จำเป็น" = ตัดฟีเจอร์เฟส 2-3 ออก (reports, JQL, roadmap, custom field, automation ฯลฯ) ทำหลัง MVP ใช้ได้จริง

---

## 1. Decisions to lock ก่อนเริ่ม (ใส่ค่า default MVP ไว้ให้ — ปรับได้)

| #    | เรื่อง (OQ)          | ค่าที่ใช้ใน MVP (แนะนำ)                                                                          |
| ---- | -------------------- | ------------------------------------------------------------------------------------------------ |
| OQ-1 | active sprint กี่อัน | **1 active sprint / board** (ง่ายสุด)                                                            |
| OQ-2 | ลบข้อมูล             | **Soft delete** (`deletedAt`) ทุก entity                                                         |
| OQ-3 | multi-tenant         | **Single organization** (เก็บ orgId ไว้ แต่ไม่ทำ UI org)                                         |
| OQ-4 | auth                 | **Email/password + Google OAuth** (Auth.js v5)                                                   |
| OQ-5 | time tracking        | **ไม่ทำใน MVP** (เฟส 3)                                                                          |
| OQ-6 | hierarchy เหนือ Epic | **ไม่มี** — 3 ชั้น (Epic > Story/Task/Bug > Subtask)                                             |
| OQ-7 | ภาษา                 | **ไทยก่อน** + วางโครง next-intl ไว้ (แปลเต็มเฟส 2), เก็บเวลาเป็น UTC                             |
| D-1  | deployment           | **Container platform เดียว** (Railway/Render/Fly) — รองรับ worker + real-time ง่ายกว่าแยก Vercel |
| D-2  | real-time            | **Pusher/Ably (managed)** — ไม่ self-host ตอน MVP                                                |

> ถ้าจะเปลี่ยนข้อไหน บอกก่อนเริ่ม M0 เพราะบางข้อ (multi-tenant, deployment) กระทบโครงตั้งแต่ต้น

---

## 2. จุดที่ปรับให้เข้าใจแล้ว (จากการตรวจรอบนี้)

- **Workflow**: MVP ให้ **embed ใน project** (1 project = 1 workflow) — คอลเลกชัน `workflows` แยกเป็นเฟส 2 (แก้ในเอกสาร 03 แล้ว)
- **Board**: MVP board = **issue ทั้งหมดของ project** ไม่ต้องมี saved filter (board-backed-by-filter เป็นเฟส 2)
- **Organization**: MVP เป็น org เดียว ไม่มีหน้าจัดการ org
- **auth.config.ts vs auth.ts**: `auth.config` = ส่วนที่ไม่แตะ DB ใช้ที่ `proxy.ts` / `auth.ts` = ประกอบ adapter + authorize ที่ query DB — แยกเพื่อไม่ให้ proxy ผูก adapter + query DB ทุก request (⚠️ แก้จากเวอร์ชันก่อน: Next 16 proxy รันบน **nodejs** ไม่ใช่ edge — ดู `03` §6.1)

---

## 3. Milestones ภาพรวม

```mermaid
flowchart LR
    M0[M0 Setup & Infra] --> M1[M1 Auth & RBAC]
    M1 --> M2[M2 Project & Issue]
    M2 --> M3[M3 Workflow & Board]
    M3 --> M4[M4 Backlog & Sprint]
    M2 --> M5[M5 Collaboration]
    M3 --> M6[M6 Polish & Release]
    M4 --> M6
    M5 --> M6
```

---

## 4. Task Breakdown

### M0 — Project Setup & Infra

| Task | งาน                                                                             | Depends   | DoD                                                  | Size |
| ---- | ------------------------------------------------------------------------------- | --------- | ---------------------------------------------------- | ---- |
| T0.1 | สร้าง Next.js 16 (App Router, TS, Tailwind) + โครง `src/` ตาม architecture §3   | -         | รันหน้า placeholder ได้, โครงโฟลเดอร์ครบ             | M    |
| T0.2 | Tooling: ESLint/Prettier/strict TS + Husky + lint-staged + Conventional Commits | T0.1      | pre-commit block โค้ดผิด lint                        | S    |
| T0.3 | `docker-compose.yml`: MongoDB (replica set 1-node) + Redis                      | -         | `docker compose up` ต่อ DB/Redis ได้                 | S    |
| T0.4 | `server/db/connect.ts` (mongoose cached) + `mongoClient.ts` (สำหรับ adapter)    | T0.1,T0.3 | เชื่อม DB สำเร็จ, hot-reload ไม่สร้าง connection ซ้ำ | M    |
| T0.5 | Error catalog (`AppError`) + response format กลาง + zod error handler           | T0.1      | ทุก API คืน `{error:{code,message,field?}}` ตาม D2   | S    |
| T0.6 | CI (`ci.yml`): typecheck + lint + test บน PR                                    | T0.2      | PR รัน CI ผ่าน                                       | S    |

### M1 — Auth & RBAC (FR-017, FR-018 / US-010)

| Task | งาน                                                                                                    | Depends | DoD                                            | Size |
| ---- | ------------------------------------------------------------------------------------------------------ | ------- | ---------------------------------------------- | ---- |
| T1.1 | Model: `user`, `organization` (Mongoose) + index                                                       | T0.4    | สร้าง user/org ใน DB ได้                       | S    |
| T1.2 | Auth.js v5: `auth.config.ts` + `auth.ts` (Credentials + Google) + `@auth/mongodb-adapter`, session=jwt | T1.1    | ล็อกอินผ่าน Google + credentials ได้           | L    |
| T1.3 | Register flow: server action + zod + bcrypt hash + กันอีเมลซ้ำ                                         | T1.2    | สมัคร → มี user + auto sign-in                 | M    |
| T1.4 | Login/Logout UI (`(auth)/login`,`register`) + error state                                              | T1.2    | กรอกผิดแจ้ง error, ถูก → เข้า /dashboard       | M    |
| T1.5 | `proxy.ts` guard: กันเข้าหน้า `(app)/**` และ `/api/**` ถ้าไม่ล็อกอิน                                   | T1.2    | ไม่ล็อกอิน → redirect/401                      | S    |
| T1.6 | RBAC: `rbac.ts` (`requireProjectRole`, `can`) + PERMISSIONS map จาก spec B7                            | T1.1    | เรียกใน service แล้ว block role ที่ไม่มีสิทธิ์ | M    |

### M2 — Project & Issue Core (FR-001,002,003 / US-001,002)

| Task | งาน                                                                                                  | Depends        | DoD                                                  | Size |
| ---- | ---------------------------------------------------------------------------------------------------- | -------------- | ---------------------------------------------------- | ---- |
| T2.1 | Model: `project` (embed members/workflow/issueTypes/components) + `counter`                          | T0.4           | สร้าง project + key unique ได้                       | M    |
| T2.2 | Seed script: default workflow (To Do/In Progress/Done + transitions), issue types, roles, link types | T2.1           | รัน seed → project ใหม่ใช้งานได้ทันที                | M    |
| T2.3 | Project CRUD API + หน้า list/create/settings (members, components)                                   | T2.1,T1.6      | Admin/Manager สร้าง/แก้ project ได้ตามสิทธิ์         | L    |
| T2.4 | Model: `issue` (ครบ field + version + deletedAt) + index ตาม §5.2                                    | T2.1           | insert/query issue ได้                               | M    |
| T2.5 | Issue key generator (atomic `counters.$inc`)                                                         | T2.4           | สร้าง 100 issue พร้อมกัน key ไม่ซ้ำ (BR-001)         | S    |
| T2.6 | Issue create/edit: service + zod + validate hierarchy (BR-002 subtask leaf) + API + `M1 IssueForm`   | T2.4,T2.5,T1.6 | สร้าง/แก้ issue, subtask เป็น parent ไม่ได้ (US-002) | L    |
| T2.7 | Optimistic locking (BR-011) ทุก update issue                                                         | T2.4           | update ด้วย version เก่า → 409                       | S    |

### M3 — Workflow & Board + Real-time (FR-004,005,006,024 / US-003)

| Task | งาน                                                                                                                            | Depends   | DoD                                                   | Size |
| ---- | ------------------------------------------------------------------------------------------------------------------------------ | --------- | ----------------------------------------------------- | ---- |
| T3.1 | Model: `statusHistory` + `activityLog` + service เขียน log ทุกการเปลี่ยน                                                       | T2.4      | เปลี่ยน field → มี log + timestamp+actor (FR-005,016) | M    |
| T3.2 | Transition service: ตรวจ transition ที่อนุญาต + condition/permission + set resolution ตอน Done (BR-003,006) ใน **transaction** | T3.1,T1.6 | ย้าย status ถูกกติกา, ผิด → 403; เขียน history atomic | L    |
| T3.3 | Model: `board` (columns↔status mapping) + สร้าง board default ตอนสร้าง project                                                 | T2.1      | project มี Kanban board อัตโนมัติ                     | M    |
| T3.4 | Board UI + @dnd-kit ลากการ์ด → เรียก transition + optimistic update (TanStack Query)                                           | T3.2,T3.3 | ลากการ์ดข้ามคอลัมน์ = เปลี่ยน status (US-003)         | L    |
| T3.5 | Real-time: `realtime/publisher.ts` (Pusher) + `/api/realtime/auth` + subscribe ที่ board                                       | T3.4      | คน 2 คนเห็นการ์ดขยับ near-realtime (A2)               | M    |

### M4 — Backlog & Sprint (FR-007,008,022 / US-004,005,006)

| Task | งาน                                                                               | Depends   | DoD                                                 | Size |
| ---- | --------------------------------------------------------------------------------- | --------- | --------------------------------------------------- | ---- |
| T4.1 | LexoRank: `rank.service.ts` (`rankBetween`, rebalance job) + field `issue.rank`   | T2.4      | ลากจัดลำดับ backlog ไม่รีเลขทั้งชุด (FR-022)        | M    |
| T4.2 | Backlog UI: list + drag rank + inline story points + ลาก issue เข้า/ออก sprint    | T4.1,T3.3 | จัดลำดับ + ใส่ points ได้ (US-006)                  | L    |
| T4.3 | Model: `sprint` + create/start API (จำกัด 1 active — OQ-1)                        | T3.3      | สร้าง/เริ่ม sprint, เกินลิมิต → เตือน (US-004)      | M    |
| T4.4 | Close sprint: ย้ายงาน status≠Done ตาม moveUnfinishedTo + snapshot points (BR-009) | T4.3,T3.1 | ปิด sprint งานค้างเด้งกลับ/ไป sprint ถัดไป (US-005) | M    |

### M5 — Collaboration (FR-014,015,016 / US-009)

| Task | งาน                                                                                         | Depends   | DoD                                         | Size |
| ---- | ------------------------------------------------------------------------------------------- | --------- | ------------------------------------------- | ---- |
| T5.1 | Model `comment` + API + CommentList UI + @mention (ผูก userId)                              | T2.4      | คอมเมนต์ + mention ในหน้า issue ได้         | M    |
| T5.2 | Rich text editor (TipTap) เก็บ JSON + sanitize (description/comment)                        | T2.6,T5.1 | ใส่รูป/โค้ด/mention, render ปลอดภัย (A1)    | M    |
| T5.3 | Attachment: `/api/uploads/presign` + S3 + `attachment` model + thumbnail (sharp)            | T2.4      | แนบไฟล์/ดู preview ได้ (A3)                 | M    |
| T5.4 | Watcher + notification: `notification` model + BullMQ worker + email (Resend) + in-app list | T3.1,T0.3 | เปลี่ยน/comment → watcher ได้ noti (FR-015) | L    |
| T5.5 | Activity tab ในหน้า issue (แสดง activityLog)                                                | T3.1      | เห็นประวัติการเปลี่ยนแปลงครบ                | S    |

### M6 — Polish & Release

| Task | งาน                                                                                        | Depends | DoD                                        | Size |
| ---- | ------------------------------------------------------------------------------------------ | ------- | ------------------------------------------ | ---- |
| T6.1 | บังคับ Permission matrix (B7) ทุก endpoint/action + ซ่อนปุ่มตามสิทธิ์                      | M1-M5   | Viewer read-only, Member ทำได้ตามตาราง     | M    |
| T6.2 | Rate limit (`/api/auth` + create) + security pass (NoSQL injection, secret)                | T1.2    | brute-force ถูกจำกัด, audit ผ่าน           | M    |
| T6.3 | i18n โครง next-intl (ไทยก่อน) + timezone แสดงผลถูก                                         | T0.1    | สลับ locale ได้, วันที่ตาม timezone ผู้ใช้ | M    |
| T6.4 | Tests: unit (rank/transition/hierarchy) + e2e (login, create issue, drag) + seed test data | ทุก M   | CI เขียว, ครอบ flow หลัก                   | L    |
| T6.5 | Deploy: container platform + Atlas + Redis + worker + migration + Sentry/pino              | M0-M5   | ระบบขึ้น staging ใช้งานครบ MVP             | L    |

---

## 5. Definition of Done (ระดับ global — ทุก task ต้องผ่าน)

- ผ่าน typecheck + lint + test ที่เกี่ยวข้อง
- API: มี auth check → zod validate → permission → service → error catalog
- เปลี่ยนแปลงข้อมูลสำคัญ → เขียน `activityLog`/`statusHistory`
- มี unit test สำหรับ business rule (ถ้ามี BR เกี่ยวข้อง)
- ไม่มี secret/model รั่วไป client

---

## 6. ลำดับความสำคัญ & MVP ที่ "ใช้ได้จริงเร็วสุด"

ถ้าต้องการเห็นของใช้งานเร็วที่สุด (thin slice): **M0 → M1 → T2.1-T2.6 → T3.1-T3.4** = ล็อกอิน + สร้าง project/issue + board ลากเปลี่ยนสถานะได้ (เดโมได้แล้ว) จากนั้นค่อยเติม M4/M5/M6

**สรุปจำนวน task MVP: ~32 task** ข้าม 7 milestone — ตัดฟีเจอร์เฟส 2-3 (reports, JQL, roadmap, custom field, config scheme, bulk, webhook, automation, issue security, worklog) ออกทั้งหมด

---

## 7. ยังขาด/ต้องเตรียมก่อน develop

- ตอบ/ยืนยัน **Decisions §1** (โดยเฉพาะ deployment, multi-tenant) — กระทบโครง
- เตรียม **บัญชี/คีย์**: MongoDB Atlas, Pusher/Ably, Google OAuth client, Resend, S3/R2, Sentry
- ยังไม่มีในแผน (จงใจ ทำเฟสถัดไป): **UI wireframe/design system รายละเอียด** — ถ้าต้องการ ทำ M0.5 เพิ่ม (ออกแบบ shadcn theme + หน้า key screens) ก่อน M2

> พร้อมเริ่มแล้ว: ยืนยัน Decisions §1 → ผมช่วยลงมือ M0/M1 เป็นโค้ดจริงต่อได้เลย

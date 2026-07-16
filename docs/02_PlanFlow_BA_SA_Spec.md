# แพลนเอง (Peng) — BA/SA Specification v0.2

### เว็บแอปพลิเคชันวางแผนงาน (Jira-inspired) — เอกสารสำหรับพัฒนา

> เอกสารนี้แปลง requirement → สเปกที่ developer นำไปเขียนโค้ดได้จริง อ้างอิงแนวคิดจาก Jira (ดูเอกสารวิจัย `01_Jira_Research_Report.md`)
> ชื่อระบบ: **แพลนเอง (Peng)** — โค้ด/repo/db ใช้ `peng`, issue key prefix `PENG`
> ทุก design ในชั้น SA อ้างรหัส FR/BR จากชั้น BA (traceability)

---

# Part A: Business Analysis (ชั้นธุรกิจ)

## A1. ภาพรวมและเป้าหมาย

**เป้าหมาย**: สร้างเว็บแอปวางแผนและติดตามงานที่ยืดหยุ่นแบบ Jira ใช้ได้กับงานทุกรูปแบบ (software, marketing, operations) โดยเป็นระบบข้อมูลของตัวเอง (self-hosted, own data)

**ขอบเขต (Scope) เวอร์ชัน 1**:

- Core: Project, Issue (work item), Issue Type + hierarchy, Board (Kanban/Scrum), Workflow/Status
- Planning: Backlog, Sprint, Roadmap/Timeline, Estimation
- Reports/Dashboard: Burndown, Velocity, Cumulative Flow, Dashboard
- Collaboration: Comment, Attachment, Watcher, Notification, Activity log
- Search: Filter + query แบบ JQL-like

**นอกขอบเขต v1** (พิจารณาภายหลัง): Advanced Roadmaps (capacity/scenario), Git integration, automation rules (FR-030), issue security level (FR-029), mobile app, custom field แบบซับซ้อนทุกชนิด

**คำแนะนำ MVP (ตัด scope รอบแรกให้ส่งได้เร็ว)** — ชุด FR ทั้งหมดใหญ่เกินสำหรับ build เดียว เสนอแบ่งเป็นเฟส:

- **MVP (เฟส 1) — ทำก่อน**: FR-001..008, FR-014, FR-016, FR-017, FR-018, FR-022 (Project/Issue/Hierarchy/Workflow/Board/Backlog/Sprint/Comment/Activity/Permission/Ranking) = ระบบวางแผนงานใช้จริงได้ครบวงจร
- **เฟส 2**: FR-009..013, FR-015, FR-020, FR-021, FR-024 (Estimation/Roadmap/Reports/Dashboard/JQL/Notification/Label-Component/Links/Board-filter)
- **เฟส 3 / v2**: FR-019, FR-023, FR-025..030 (Custom fields, Config schemes, Versions, Worklog, Bulk ops, Webhooks, Issue security, Automation)

> ถ้าอยากได้ MVP เล็กกว่านี้อีก ตัด Scrum/Sprint (FR-008) ออกเหลือ Kanban อย่างเดียวก่อนได้

**ผู้เกี่ยวข้อง (Personas)**:

| Persona                | บทบาท           | ความต้องการหลัก                                    |
| ---------------------- | --------------- | -------------------------------------------------- |
| Admin                  | ผู้ดูแลระบบ     | ตั้งค่า project, workflow, permission, user        |
| Project Lead / Manager | หัวหน้าโปรเจกต์ | วางแผน sprint/roadmap, ดู report, จัดลำดับ backlog |
| Member / Developer     | สมาชิกทีม       | รับงาน อัปเดตสถานะ คอมเมนต์                        |
| Viewer / Stakeholder   | ผู้ชม           | ดูความคืบหน้า อ่านอย่างเดียว                       |

## A2. Process Flow (To-be)

```mermaid
flowchart TD
    A[Admin สร้าง Project + ตั้ง Workflow] --> B[Manager สร้าง Issue เข้า Backlog]
    B --> C[Manager จัดลำดับ + ประมาณ Story Points]
    C --> D{ทีมแบบไหน?}
    D -->|Scrum| E[สร้าง Sprint + ดึง Issue เข้า Sprint]
    D -->|Kanban| F[Issue อยู่บน Kanban board]
    E --> G[Member ลากการ์ดข้าม status = Transition]
    F --> G
    G --> H[ระบบบันทึก status history + activity log]
    H --> I[ระบบคำนวณ Report: Burndown / Velocity / CFD]
    G --> J[Comment / Attach / Notify watcher]
    E --> K[ปิด Sprint: งานไม่เสร็จเด้งกลับ Backlog]
```

## A3. User Stories

> รูปแบบ: US-xxx + Acceptance Criteria (Given/When/Then) อย่างน้อย 2 ข้อ (ปกติ + ผิดพลาด)

**US-001 — สร้าง Issue**
ในฐานะ Member ฉันต้องการสร้าง issue พร้อมระบุ type และ summary เพื่อบันทึกงานเข้าระบบ

- Given ฉันอยู่ในโปรเจกต์ที่มีสิทธิ์ Create When กรอก summary + เลือก type แล้วกด Save Then ระบบสร้าง issue ใหม่พร้อม key (เช่น PENG-101) และ status เริ่มต้น "To Do"
- Given ฉันไม่กรอก summary When กด Save Then ระบบแสดง error "Summary is required" และไม่สร้าง issue

**US-002 — จัดลำดับชั้นงาน (hierarchy)**
ในฐานะ Manager ฉันต้องการผูก story/task เข้ากับ epic และ subtask เข้ากับ story เพื่อจัดโครงสร้างงานก้อนใหญ่

- Given มี epic อยู่ When ฉันตั้ง parent ของ story เป็น epic นั้น Then story แสดงภายใต้ epic ทั้งบน backlog และ roadmap
- Given ฉันพยายามตั้ง subtask เป็น parent ของ issue อื่น When บันทึก Then ระบบปฏิเสธ (subtask เป็น leaf) พร้อม error

**US-003 — เปลี่ยนสถานะผ่าน Board**
ในฐานะ Member ฉันต้องการลากการ์ดข้ามคอลัมน์ เพื่อเปลี่ยนสถานะงาน

- Given issue อยู่คอลัมน์ To Do When ฉันลากไป In Progress Then status เปลี่ยนเป็น In Progress และระบบบันทึก transition ลง status history พร้อม timestamp + ผู้ทำ
- Given transition มี condition ที่ฉันไม่ผ่านสิทธิ์ When ฉันลากการ์ด Then ระบบปฏิเสธและคืนการ์ดกลับคอลัมน์เดิม

**US-004 — วางแผน Sprint**
ในฐานะ Manager ฉันต้องการสร้าง sprint และดึง issue จาก backlog เข้ามา เพื่อวางแผนรอบงาน

- Given มี issue ใน backlog When ฉันสร้าง sprint กำหนดวันเริ่ม-จบ แล้วลาก issue เข้า sprint Then issue ผูกกับ sprint นั้น
- Given ถึงลิมิต active sprint ที่ตั้งไว้ (ค่าลิมิตยังไม่สรุป — OQ-1) When ฉันพยายาม start sprint เกินลิมิต Then ระบบปฏิเสธ/เตือนตาม BR-004

**US-005 — ปิด Sprint**
ในฐานะ Manager ฉันต้องการปิด sprint เมื่อครบรอบ เพื่อสรุปผลและย้ายงานค้าง

- Given sprint active มีงานไม่เสร็จ When ฉันปิด sprint Then งานที่ status ยังไม่ Done เด้งกลับ backlog หรือย้ายไป sprint ถัดไปตามที่เลือก และระบบบันทึก sprint report
- Given sprint ไม่มีงานเลย When ปิด Then ระบบปิดได้ปกติและ velocity ของ sprint = 0

**US-006 — Estimation ด้วย Story Points**
ในฐานะ Manager ฉันต้องการใส่ story points ให้ issue เพื่อประมาณขนาดงานและใช้คำนวณ report

- Given issue เป็น story/task When ฉันใส่ค่า story points (ตัวเลข ≥ 0) Then ค่าถูกบันทึกและนำไปคิดใน burndown/velocity
- Given issue เป็น subtask When ฉันใส่ story points Then ค่าไม่ถูกนับใน burndown ของ parent (ตาม BR-005)

**US-007 — ดู Report**
ในฐานะ Manager ฉันต้องการดู burndown/velocity/CFD เพื่อติดตามความคืบหน้า

- Given sprint มีข้อมูล status history When ฉันเปิด burndown Then กราฟแสดง remaining points ต่อวันเทียบ ideal line
- Given ยังไม่มี sprint ที่ปิด When เปิด velocity Then ระบบแสดง "No completed sprints yet"

**US-008 — ค้นหา/กรอง Issue (query)**
ในฐานะ Member ฉันต้องการกรอง issue ตามเงื่อนไข เพื่อหางานที่เกี่ยวข้อง

- Given มี issue หลายรายการ When ฉันกรอง `assignee = me AND status != Done` Then ระบบคืนเฉพาะงานของฉันที่ยังไม่เสร็จ
- Given query ผิด syntax When ฉัน submit Then ระบบแสดง error ชี้ตำแหน่งที่ผิด ไม่ crash

**US-009 — Comment & Notification**
ในฐานะ Member ฉันต้องการคอมเมนต์และ mention เพื่อสื่อสารในบริบทของงาน

- Given ฉันเปิด issue When ฉันคอมเมนต์และ @mention เพื่อนร่วมทีม Then comment ถูกบันทึกและผู้ถูก mention + watcher ได้รับ notification
- Given ฉันไม่มีสิทธิ์ comment ในโปรเจกต์ When ฉันพยายามคอมเมนต์ Then ปุ่มถูกซ่อน/ปฏิเสธ

**US-010 — จัดการ Permission (Role-based)**
ในฐานะ Admin ฉันต้องการกำหนดสิทธิ์ผ่าน role ต่อโปรเจกต์ เพื่อคุมการเข้าถึง

- Given มี user และ project When ฉัน assign user เข้า role "Member" ของ project A Then user ได้สิทธิ์ตาม role นั้นเฉพาะ project A (role เป็น project-specific)
- Given user อยู่ role Viewer When user พยายามแก้ issue Then ระบบปฏิเสธ (read-only)

**US-011 — วางแผนภาพใหญ่ด้วย Roadmap/Timeline**
ในฐานะ Manager ฉันต้องการเห็น epic บน timeline พร้อม dependency เพื่อวางแผนระยะยาว

- Given มี epic ที่มี start/due date When ฉันเปิด roadmap Then ระบบแสดงแถบ epic ตามช่วงเวลา และเส้น dependency (blocks) ระหว่างงาน
- Given epic A blocks epic B แต่ B ถูกตั้งวันเริ่มก่อน A เสร็จ When แสดง roadmap Then ระบบเน้น (highlight) dependency conflict ให้เห็น

## A4. Functional Requirements

| รหัส FR | รายละเอียด                                                                         | Priority (MoSCoW) | อ้างอิง US |
| ------- | ---------------------------------------------------------------------------------- | ----------------- | ---------- |
| FR-001  | สร้าง/แก้ไข/ลบ Project พร้อม key, lead, components, versions                       | Must              | US-010,011 |
| FR-002  | สร้าง/แก้ไข/ลบ Issue พร้อม system fields ครบ                                       | Must              | US-001     |
| FR-003  | รองรับ Issue Type + hierarchy (Epic>Story/Task/Bug>Subtask)                        | Must              | US-002     |
| FR-004  | กำหนด Workflow: status, status category, transition ต่อ project                    | Must              | US-003     |
| FR-005  | บันทึก status change history ทุกครั้งพร้อม timestamp+actor                         | Must              | US-003,007 |
| FR-006  | Board แบบ Kanban/Scrum ที่ map คอลัมน์กับ status + drag to transition              | Must              | US-003     |
| FR-007  | Backlog: จัดลำดับ (rank) + ประมาณการ                                               | Must              | US-004,006 |
| FR-008  | Sprint: สร้าง/start/close + ย้ายงานค้าง                                            | Must              | US-004,005 |
| FR-009  | Estimation ด้วย Story Points (config หน่วยได้)                                     | Should            | US-006     |
| FR-010  | Roadmap/Timeline แสดง epic ตามช่วงเวลา + dependency                                | Should            | US-011     |
| FR-011  | Reports: Burndown, Velocity, CFD                                                   | Should            | US-007     |
| FR-012  | Dashboard ประกอบด้วย gadget/widget ที่ผูก saved filter                             | Could             | US-007     |
| FR-013  | ค้นหา filter + query language (JQL-like) + saved filter                            | Should            | US-008     |
| FR-014  | Comment (+@mention), Attachment, Watcher                                           | Must              | US-009     |
| FR-015  | Notification ตาม event + notification scheme                                       | Should            | US-009     |
| FR-016  | Activity/history log ต่อ issue                                                     | Must              | US-003,009 |
| FR-017  | Permission แบบ role-based ต่อ project + permission scheme                          | Must              | US-010     |
| FR-018  | User management + authentication                                                   | Must              | US-010     |
| FR-019  | Custom fields ต่อ project (text/number/select/date/user)                           | Could             | US-001     |
| FR-020  | Label & Component filtering                                                        | Should            | US-008     |
| FR-021  | Issue Link (blocks/relates/duplicates/clones) + แสดง dependency                    | Should            | US-002     |
| FR-022  | Ranking แบบ LexoRank (drag จัดลำดับไม่ต้องรีเลขทั้งชุด)                            | Must              | US-004     |
| FR-023  | Config Schemes: workflow/issue-type/screen/field/notification scheme reference ได้ | Should            | US-010     |
| FR-024  | Board backed by saved filter + swimlanes + WIP limit + quick filter                | Should            | US-003     |
| FR-025  | Versions/Releases (fix version, release report) + Component default assignee       | Could             | US-011     |
| FR-026  | Time tracking: original/remaining estimate + worklog                               | Could             | US-006     |
| FR-027  | Bulk operations (transition/edit/move/delete หลาย issue จากผล filter)              | Could             | US-008     |
| FR-028  | Webhooks + REST API สาธารณะสำหรับ integration                                      | Could             | US-007     |
| FR-029  | Issue Security Level (จำกัดการมองเห็น issue รายตัว)                                | Won't (v2)        | US-010     |
| FR-030  | Automation rules (trigger→condition→action)                                        | Won't (v2)        | US-003     |

## A5. Business Rules

| รหัส BR | กติกา                                                                      | ที่มา/ผู้ยืนยัน           |
| ------- | -------------------------------------------------------------------------- | ------------------------- |
| BR-001  | Issue key = `{PROJECT_KEY}-{running number}` ไม่ซ้ำทั้งระบบต่อ project     | อิงพฤติกรรม Jira          |
| BR-002  | Subtask เป็น leaf เสมอ — มี child ไม่ได้                                   | อิง Jira hierarchy        |
| BR-003  | Transition เป็น one-way; ไป-กลับต้องมี 2 transition                        | อิง Jira workflow         |
| BR-004  | Scrum board จำกัด active sprint = **1 ต่อ board** (MVP; ล็อกใน `05` §1)    | OQ-1 (ตอบแล้ว)            |
| BR-005  | Story points ของ subtask ไม่ถูกนับใน burndown/velocity ของ parent          | อิง Jira                  |
| BR-006  | Issue ปิดสมบูรณ์เมื่อมี Resolution ไม่ใช่แค่ status=Done                   | อิง Jira                  |
| BR-007  | ทุกสถานะต้องสังกัด 1 status category (To Do/In Progress/Done)              | อิง Jira                  |
| BR-008  | สิทธิ์ให้ผ่าน role เป็นหลัก, role เป็น project-specific                    | อิง Jira best practice    |
| BR-009  | เมื่อปิด sprint งาน status≠Done เด้งกลับ backlog หรือไป sprint ถัดไป       | อิง Jira                  |
| BR-010  | ลบ project = soft delete (เก็บ archive) หรือ hard delete?                  | **ต้องยืนยัน — OQ-2**     |
| BR-011  | ทุก update issue ต้องส่ง version ล่าสุด; ถ้าไม่ตรง = 409 (optimistic lock) | อิงแนวปฏิบัติ concurrency |

## A6. Open Questions

> OQ-1..OQ-7 มีค่า default MVP ที่ล็อกไว้แล้วใน `05_Peng_Implementation_Plan.md` §1 (สรุปในคอลัมน์ "สถานะ") — ปรับได้ก่อนเริ่ม M0

| OQ   | คำถาม                                               | สถานะ / decision MVP (`05` §1)          |
| ---- | --------------------------------------------------- | --------------------------------------- |
| OQ-1 | Scrum board อนุญาต active sprint พร้อมกันได้กี่อัน? | ✅ **1 active / board**                 |
| OQ-2 | ลบ project/issue เป็น soft หรือ hard delete?        | ✅ **Soft delete** (`deletedAt`)        |
| OQ-3 | multi-tenant หรือ single organization?              | ✅ **Single org** (เก็บ orgId เผื่อไว้) |
| OQ-4 | auth email/password เอง หรือ SSO/OAuth ด้วย?        | ✅ **Email/password + Google**          |
| OQ-5 | รองรับ time tracking ใน v1 ไหม?                     | ✅ **ไม่ทำใน MVP** (เฟส 3)              |
| OQ-6 | ต้องมี hierarchy เหนือ Epic (Initiative) ไหม?       | ✅ **ไม่มี** — 3 ชั้น                   |
| OQ-7 | ภาษา UI — ไทยอย่างเดียว หรือ i18n?                  | ✅ **ไทยก่อน** + วางโครง next-intl      |
| OQ-8 | Viewer ให้ comment / watch ได้ไหม?                  | ✅ **อ่านอย่างเดียว** (read-only ล้วน)  |

---

# Part B: System Analysis & Design (ชั้นระบบ)

## B1. System Overview (Context)

```mermaid
flowchart LR
    User[ผู้ใช้ / Browser] -->|HTTPS| FE[Frontend SPA]
    FE -->|REST/JSON| API[Backend API]
    API --> DB[(Relational DB)]
    API --> FS[File Storage - attachments]
    API --> MQ[Job/Queue - notification, report calc]
    MQ --> Mail[Email/Push Service]
    API --> Cache[(Cache - report/query)]
```

**Tech stack ที่แนะนำ (ปรับได้)**: Frontend = React + TypeScript; Backend = Node.js/NestJS หรือ Python/FastAPI; DB = PostgreSQL (รองรับ JSONB สำหรับ custom field); File = S3-compatible; Queue = Redis/BullMQ; Auth = JWT

## B2. Screen / Module Spec

### M1. Issue Create/Edit (รองรับ FR-002, FR-003, FR-019)

- **วัตถุประสงค์**: สร้าง/แก้ไข issue
- **Input fields**:
  | Field        | Type           | Validation                           | Required |
  | ------------ | -------------- | ------------------------------------ | -------- |
  | project      | select         | ต้องมีสิทธิ์ Create                  | ✓        |
  | issue_type   | select         | ตาม type ที่ project เปิด            | ✓        |
  | summary      | text (max 255) | ไม่ว่าง                              | ✓        |
  | description  | rich text      | -                                    | -        |
  | parent       | issue picker   | ตาม BR-002 (subtask ห้ามเป็น parent) | ตาม type |
  | assignee     | user picker    | ต้องเป็นสมาชิก project               | -        |
  | priority     | select         | Highest..Lowest                      | -        |
  | story_points | number         | ≥ 0                                  | -        |
  | labels       | multi-tag      | -                                    | -        |
  | components   | multi-select   | ตาม components ของ project           | -        |
  | due_date     | date           | -                                    | -        |
- **Actions**: Save (create/update), Cancel, Delete (ตามสิทธิ์)

### M2. Board (รองรับ FR-006, FR-005)

- แสดงคอลัมน์ผูกกับ status; ลากการ์ด = transition (เรียก API + validate condition)
- Scrum board: มี sprint switcher; Kanban board: มี WIP limit ต่อคอลัมน์

### M3. Backlog (รองรับ FR-007, FR-008)

- รายการ issue จัดลำดับด้วย drag (rank); สร้าง sprint; ลาก issue เข้า/ออก sprint; inline edit story points

### M4. Roadmap/Timeline (รองรับ FR-010)

- แถบ epic ตามช่วงวันที่ (start–due); เส้น dependency; expand ดู child

### M5. Reports Dashboard (รองรับ FR-011, FR-012)

- เลือก report + sprint/board; render กราฟจาก aggregated data

### M6. Search (รองรับ FR-013)

- structured filter + query editor (JQL-like); save เป็น saved filter

### M7. Admin — Project/Workflow/Permission (รองรับ FR-001, FR-004, FR-017, FR-018)

- CRUD project, workflow builder (status+transition), permission scheme, user/role

## B3. Data Design (ERD + Data Dictionary)

```mermaid
erDiagram
    ORGANIZATION ||--o{ USERS : has
    ORGANIZATION ||--o{ PROJECT : owns
    USERS ||--o{ PROJECT_ROLE_MEMBER : assigned
    PROJECT ||--o{ PROJECT_ROLE_MEMBER : defines
    PROJECT_ROLE ||--o{ PROJECT_ROLE_MEMBER : grants
    PROJECT ||--o{ ISSUE : contains
    PROJECT ||--o{ COMPONENT : has
    PROJECT ||--o{ VERSION : has
    PROJECT ||--o{ BOARD : has
    PROJECT ||--|| WORKFLOW : uses
    WORKFLOW ||--o{ STATUS : defines
    WORKFLOW ||--o{ TRANSITION : defines
    STATUS ||--o{ TRANSITION : from_to
    ISSUE_TYPE ||--o{ ISSUE : classifies
    ISSUE ||--o{ ISSUE : parent_of
    ISSUE }o--|| STATUS : current
    ISSUE }o--o| USERS : assignee
    ISSUE }o--o| USERS : reporter
    ISSUE }o--o| SPRINT : in
    ISSUE ||--o{ ISSUE_LABEL : tagged
    ISSUE ||--o{ ISSUE_COMPONENT : in
    ISSUE ||--o{ COMMENT : has
    ISSUE ||--o{ ATTACHMENT : has
    ISSUE ||--o{ WATCHER : watched_by
    ISSUE ||--o{ ISSUE_LINK : links
    ISSUE ||--o{ STATUS_HISTORY : logs
    ISSUE ||--o{ ACTIVITY_LOG : logs
    ISSUE ||--o{ ISSUE_CUSTOM_VALUE : stores
    BOARD ||--o{ SPRINT : contains
    BOARD ||--o{ BOARD_COLUMN : has
    BOARD_COLUMN }o--o{ STATUS : maps
    PROJECT ||--o{ CUSTOM_FIELD : defines
    CUSTOM_FIELD ||--o{ ISSUE_CUSTOM_VALUE : typed
    SAVED_FILTER }o--|| USERS : owned_by
```

**Data Dictionary (ตารางหลัก)**

`ISSUE`

| field                   | type           | null? | คำอธิบาย                                    |
| ----------------------- | -------------- | ----- | ------------------------------------------- |
| id                      | UUID/BIGINT PK | no    | รหัสภายใน                                   |
| project_id              | FK             | no    | โปรเจกต์                                    |
| issue_key               | varchar        | no    | เช่น PENG-101 (unique, BR-001)              |
| issue_type_id           | FK             | no    | ประเภท                                      |
| summary                 | varchar(255)   | no    | หัวข้อ                                      |
| description             | text           | yes   | รายละเอียด                                  |
| status_id               | FK             | no    | สถานะปัจจุบัน                               |
| resolution              | varchar        | yes   | ผลลัพธ์ (BR-006)                            |
| resolved_at             | timestamp      | yes   | เวลาปิด                                     |
| priority                | varchar        | yes   | ความเร่งด่วน                                |
| assignee_id             | FK users       | yes   | ผู้รับผิดชอบ                                |
| reporter_id             | FK users       | no    | ผู้แจ้ง                                     |
| parent_id               | FK issue       | yes   | parent (BR-002)                             |
| sprint_id               | FK sprint      | yes   | sprint ที่สังกัด                            |
| story_points            | numeric        | yes   | ประมาณการ                                   |
| rank                    | varchar/lexo   | yes   | ลำดับใน backlog                             |
| due_date                | date           | yes   | ครบกำหนด                                    |
| version                 | int            | no    | optimistic lock — กัน update ชนกัน (BR-011) |
| deleted_at              | timestamp      | yes   | soft delete (ตาม OQ-2)                      |
| created_at / updated_at | timestamp      | no    | เวลา                                        |

`STATUS`

| field       | type                        | null? | คำอธิบาย       |
| ----------- | --------------------------- | ----- | -------------- |
| id          | PK                          | no    |                |
| workflow_id | FK                          | no    |                |
| name        | varchar                     | no    | เช่น In Review |
| category    | enum(TODO,IN_PROGRESS,DONE) | no    | BR-007         |
| order       | int                         | no    | ลำดับแสดง      |

`TRANSITION`

| field          | type      | null? | คำอธิบาย                |
| -------------- | --------- | ----- | ----------------------- |
| id             | PK        | no    |                         |
| workflow_id    | FK        | no    |                         |
| from_status_id | FK status | yes   | null = any (global)     |
| to_status_id   | FK status | no    |                         |
| name           | varchar   | no    | เช่น "Start Progress"   |
| condition      | jsonb     | yes   | เงื่อนไขสิทธิ์ (BR-003) |

`STATUS_HISTORY` (สำคัญต่อ report — FR-005)

| field          | type      | null? | คำอธิบาย    |
| -------------- | --------- | ----- | ----------- |
| id             | PK        | no    |             |
| issue_id       | FK        | no    |             |
| from_status_id | FK        | yes   |             |
| to_status_id   | FK        | no    |             |
| actor_id       | FK users  | no    | ใครเปลี่ยน  |
| changed_at     | timestamp | no    | เวลาเปลี่ยน |

`SPRINT`

| field                 | type                       | null? | คำอธิบาย |
| --------------------- | -------------------------- | ----- | -------- |
| id                    | PK                         | no    |          |
| board_id              | FK                         | no    |          |
| name                  | varchar                    | no    |          |
| goal                  | text                       | yes   |          |
| state                 | enum(FUTURE,ACTIVE,CLOSED) | no    |          |
| start_date / end_date | date                       | yes   |          |
| completed_at          | timestamp                  | yes   |          |

`CUSTOM_FIELD` / `ISSUE_CUSTOM_VALUE` (FR-019) — รองรับ field ยืดหยุ่นด้วย type + JSONB value

(ตารางเสริม: `COMMENT`, `ATTACHMENT`, `WATCHER`, `ISSUE_LINK`, `ISSUE_LINK_TYPE`, `ACTIVITY_LOG`, `PROJECT_ROLE`, `PROJECT_ROLE_MEMBER`, `BOARD`, `BOARD_COLUMN`, `COMPONENT`, `VERSION`, `LABEL`, `SAVED_FILTER`, `WORKLOG`, `NOTIFICATION`, `WORKFLOW_SCHEME`, `ISSUE_TYPE_SCHEME` — โครงตาม ERD)

**`ISSUE_LINK` / `ISSUE_LINK_TYPE`** (FR-021)

| field                                  | type    | คำอธิบาย                                                   |
| -------------------------------------- | ------- | ---------------------------------------------------------- |
| source_issue_id / target_issue_id      | FK      | คู่ที่เชื่อม                                               |
| link_type_id                           | FK      | ชนิด (blocks/relates/duplicates/clones)                    |
| ISSUE_LINK_TYPE: name, inward, outward | varchar | เช่น name=Blocks, outward="blocks", inward="is blocked by" |

**`WORKLOG`** (FR-026) — issue_id, author_id, time_spent_seconds, started_at, comment
**`NOTIFICATION`** (FR-015) — recipient_id, event, issue_id, read_at, created_at
**หมายเหตุ ranking (FR-022)**: `ISSUE.rank` เก็บเป็น string แบบ LexoRank (ไม่ใช่ integer index) เพื่อแทรกลำดับได้โดยไม่รีเลขทั้งชุด

## B4. Sequence Diagram — Drag card เพื่อ Transition (flow ซับซ้อน)

```mermaid
sequenceDiagram
    actor U as Member
    participant FE as Frontend Board
    participant API as Backend API
    participant DB as Database
    participant Q as Queue
    U->>FE: ลากการ์ด To Do → In Progress
    FE->>API: POST /issues/{key}/transitions {toStatus}
    API->>DB: อ่าน transition + condition
    alt ไม่ผ่าน condition/permission
        API-->>FE: 403 Forbidden
        FE-->>U: คืนการ์ดกลับ + แจ้ง error
    else ผ่าน
        API->>DB: UPDATE issue.status + INSERT status_history
        API->>DB: INSERT activity_log
        API->>Q: enqueue notification (watchers)
        API-->>FE: 200 OK {issue}
        FE-->>U: การ์ดอยู่คอลัมน์ใหม่
        Q->>Q: ส่ง notification async
    end
```

## B5. API Spec (ตัวอย่าง endpoint หลัก)

```
POST /api/v1/issues                         (รองรับ FR-002, FR-003)
Request:  { "projectId":"...", "issueTypeId":"...", "summary":"...",
            "parentId":null, "assigneeId":null, "storyPoints":3 }
Response 201: { "id":"...", "issueKey":"PENG-101", "status":{"name":"To Do","category":"TODO"} }
Error: 400 summary required | 403 no permission | 422 subtask cannot be parent (BR-002)

GET  /api/v1/issues?jql=assignee=me AND status!=Done   (รองรับ FR-013)
Response 200: { "total":12, "items":[ ... ] }
Error: 400 invalid query (ชี้ตำแหน่ง)

POST /api/v1/issues/{key}/transitions       (รองรับ FR-004, FR-005)
Request:  { "toStatusId":"..." }
Response 200: { "status":{...} }   Error: 403 condition failed (BR-003)

POST /api/v1/sprints                         (รองรับ FR-008)
Request:  { "boardId":"...","name":"Sprint 5","startDate":"...","endDate":"..." }
Response 201: { "id":"...","state":"FUTURE" }

POST /api/v1/sprints/{id}/complete           (รองรับ FR-008, BR-009)
Request:  { "moveUnfinishedTo":"backlog" | "sprintId" }
Response 200: { "state":"CLOSED","moved":4 }

GET  /api/v1/reports/burndown?sprintId=...   (รองรับ FR-011, BR-005)
Response 200: { "ideal":[...], "actual":[{ "date":"...","remaining":21 }] }

GET  /api/v1/reports/velocity?boardId=...
Response 200: { "sprints":[{ "name":"S4","committed":30,"completed":26 }] }

POST /api/v1/issues/{key}/comments           (รองรับ FR-014, FR-015)
Request:  { "body":"...","mentions":["userId"] }
Response 201: { "id":"..." }   -> enqueue notification
```

มาตรฐาน: auth = Bearer JWT; error รูปแบบ `{ "error":{ "code":"...","message":"...","field":"..." } }`; pagination = `?page=&size=`

## B6. Validation & Error Handling (BR → จุดตรวจ → ข้อความ)

| BR     | จุดตรวจในระบบ                                                       | ข้อความ error ที่ผู้ใช้เห็น                                      |
| ------ | ------------------------------------------------------------------- | ---------------------------------------------------------------- |
| BR-001 | ตอน create issue (generate key แบบ atomic ด้วย counter)             | (ไม่แสดง; ระบบจัดการเอง)                                         |
| BR-002 | validate parentId ก่อนบันทึก (subtask เป็น leaf)                    | "Subtask ไม่สามารถเป็น parent ของงานอื่นได้"                     |
| BR-003 | ตรวจ transition ที่อนุญาตจาก status ปัจจุบัน + condition/permission | "ไม่สามารถย้ายไปสถานะนี้ได้" / "คุณไม่มีสิทธิ์ทำ transition นี้" |
| BR-004 | ตอน start sprint เช็คจำนวน active sprint ต่อ board (MVP=1)          | "มี sprint ที่กำลัง active อยู่แล้ว ต้องปิดก่อนจึงเริ่มใหม่ได้"  |
| BR-005 | ตอนคำนวณ burndown/velocity — ไม่รวม story points ของ subtask        | (ไม่แสดง; ระบบจัดการเอง)                                         |
| BR-006 | ตอน transition เข้าหมวด Done → บังคับ/เซ็ต Resolution               | "กรุณาเลือกผลลัพธ์ (Resolution) ก่อนปิดงาน"                      |
| BR-007 | ตอนสร้าง/แก้ status → ต้องเลือก 1 category                          | "สถานะต้องสังกัดหมวด To Do / In Progress / Done"                 |
| BR-008 | ตอนเช็คสิทธิ์ทุก action → ใช้ role ต่อ project                      | "คุณไม่มีสิทธิ์ทำรายการนี้ในโปรเจกต์นี้" (403)                   |
| BR-009 | ตอน close sprint → ย้ายงาน status≠Done ตามปลายทางที่เลือก           | (ไม่แสดง; ถามปลายทาง backlog/next sprint)                        |
| BR-010 | ตอนลบ project/issue → soft delete (set `deletedAt`)                 | "ย้ายไปถังขยะแล้ว (กู้คืนได้)"                                   |
| BR-011 | ตอน update issue → เทียบ `version` (optimistic lock)                | "ข้อมูลถูกแก้ไขโดยผู้อื่นไปแล้ว กรุณาโหลดใหม่" (409)             |

## B7. Permission Matrix (RBAC — role ต่อ project)

> role hierarchy: **Admin > Manager > Member > Viewer** (role เป็น project-specific ตาม BR-008); ค่า ✓ = ทำได้, ✗ = ไม่ได้
> ตารางนี้คือ source of truth ของ `PERMISSIONS[action][role]` ใน `rbac.ts` (อ้างใน architecture §6.5 และ implementation T1.6, T6.1)

| การกระทำ (action)                                  | FR/US          | Admin | Manager | Member | Viewer |
| -------------------------------------------------- | -------------- | :---: | :-----: | :----: | :----: |
| ดู project / issue / board / report                | FR-001,002,011 |   ✓   |    ✓    |   ✓    |   ✓    |
| สร้างโปรเจกต์                                      | FR-001         |   ✓   |    ✗    |   ✗    |   ✗    |
| แก้ตั้งค่าโปรเจกต์ (members, components, versions) | FR-001         |   ✓   |    ✓    |   ✗    |   ✗    |
| ลบ / archive โปรเจกต์                              | FR-001,BR-010  |   ✓   |    ✗    |   ✗    |   ✗    |
| จัดการ workflow (status / transition)              | FR-004         |   ✓   |    ✓    |   ✗    |   ✗    |
| สร้าง / แก้ issue                                  | FR-002,003     |   ✓   |    ✓    |   ✓    |   ✗    |
| ลบ issue                                           | FR-002,BR-010  |   ✓   |    ✓    |   ✗    |   ✗    |
| ทำ transition (ลากการ์ดเปลี่ยนสถานะ)               | FR-006         |   ✓   |    ✓    |   ✓    |   ✗    |
| จัดลำดับ backlog (rank)                            | FR-007,022     |   ✓   |    ✓    |   ✓    |   ✗    |
| สร้าง / start / close sprint                       | FR-008         |   ✓   |    ✓    |   ✗    |   ✗    |
| ใส่/แก้ story points (estimation)                  | FR-009         |   ✓   |    ✓    |   ✓    |   ✗    |
| comment / attach / เพิ่ม watcher                   | FR-014         |   ✓   |    ✓    |   ✓    |   ✗    |
| assign role ให้ user ภายในโปรเจกต์                 | FR-017         |   ✓   |    ✓    |   ✗    |   ✗    |
| จัดการ user ระดับ org + permission scheme          | FR-017,018     |   ✓   |    ✗    |   ✗    |   ✗    |

> หมายเหตุ: **Viewer = read-only ล้วน** (comment/watch ไม่ได้) — ยืนยันแล้ว (OQ-8, 16 ก.ค. 2026)

---

# Part C: Traceability Matrix

> เชื่อม US → FR → Screen/Module (B2) → API (B5) → DB collection (ดู `03_..._Architecture` §5.2) เพื่อไล่ผลกระทบได้ครบสาย

| US                           | FR             | Screen/Module        | API หลัก                                  | Collection หลัก                             |
| ---------------------------- | -------------- | -------------------- | ----------------------------------------- | ------------------------------------------- |
| US-001 สร้าง issue           | FR-002,003     | M1 Issue Create/Edit | `POST /api/issues`                        | `issues`, `counters`                        |
| US-002 hierarchy             | FR-003,021     | M1, M4 Roadmap       | `POST/PATCH /api/issues/{key}`            | `issues` (parentId), `issueLinks`           |
| US-003 transition ผ่าน board | FR-004,005,006 | M2 Board             | `POST /api/issues/{key}/transitions`      | `issues`, `statusHistory`, `activityLogs`   |
| US-004 วางแผน sprint         | FR-007,008,022 | M3 Backlog           | `POST /api/sprints`, `PATCH .../rank`     | `sprints`, `issues`                         |
| US-005 ปิด sprint            | FR-008         | M3 Backlog           | `POST /api/sprints/{id}/complete`         | `sprints`, `issues`, `statusHistory`        |
| US-006 estimation            | FR-009         | M1, M3               | `PATCH /api/issues/{key}`                 | `issues` (storyPoints)                      |
| US-007 ดู report             | FR-011,012     | M5 Reports           | `GET /api/reports/burndown` · `/velocity` | `statusHistory`, `sprints`                  |
| US-008 ค้นหา/กรอง            | FR-013,020     | M6 Search            | `GET /api/issues?jql=...`, `/api/filters` | `issues`, `savedFilters`                    |
| US-009 comment & notify      | FR-014,015,016 | M1 IssueDetail       | `POST /api/issues/{key}/comments`         | `comments`, `notifications`, `activityLogs` |
| US-010 permission            | FR-017,018     | M7 Admin             | `/api/projects/{key}` (members)           | `projects.members`, `users`                 |
| US-011 roadmap               | FR-010,021     | M4 Roadmap           | `GET /api/issues` (epic+links)            | `issues`, `issueLinks`                      |

---

# Part D: Developer Handoff (รายละเอียดส่งต่อ dev)

## D1. Conventions

- ทุก endpoint: **auth check → zod validate → permission (B7) → service → response** (ลำดับคงที่)
- Response error รูปแบบเดียว: `{ "error": { "code": "...", "message": "...", "field"?: "..." } }`
- ทุกการเปลี่ยนแปลงข้อมูลสำคัญ → เขียน `activityLogs` (+`statusHistory` ถ้าเปลี่ยน status) เสมอ

## D2. Error Catalog (อ้างใน architecture §3 `AppError` และ implementation T0.5)

| code               | HTTP | เกิดเมื่อ                                                             | ที่มา (BR)     |
| ------------------ | :--: | --------------------------------------------------------------------- | -------------- |
| `VALIDATION_ERROR` | 400  | zod validate input ไม่ผ่าน (มี `field`)                               | -              |
| `UNAUTHENTICATED`  | 401  | ไม่มี session / token หมดอายุ                                         | -              |
| `FORBIDDEN`        | 403  | role ไม่มีสิทธิ์ทำ action / transition condition ไม่ผ่าน              | BR-003, BR-008 |
| `NOT_FOUND`        | 404  | ไม่พบ resource (project/issue key)                                    | -              |
| `CONFLICT`         | 409  | version ไม่ตรง (optimistic lock) / duplicate key / เกิน active sprint | BR-004, BR-011 |
| `UNPROCESSABLE`    | 422  | ผิด business rule (subtask เป็น parent, resolution ว่างตอนปิด)        | BR-002, BR-006 |
| `RATE_LIMITED`     | 429  | เกิน rate limit (auth / create)                                       | -              |
| `INTERNAL`         | 500  | error ไม่คาดคิด (log ไป Sentry, ไม่ leak รายละเอียด)                  | -              |

## D3. Seed Data (อ้างใน architecture §12 และ implementation T2.2 — `scripts/seed.ts`)

ทุกโปรเจกต์ใหม่ต้อง seed ค่า default เหล่านี้เพื่อใช้งานได้ทันที:

- **Issue Types** (พร้อม level): `Epic` (L3) → `Story`/`Task`/`Bug` (L2) → `Subtask` (L1)
- **Default Workflow**: statuses `To Do`(TODO) → `In Progress`(IN_PROGRESS) → `Done`(DONE); transitions ทั้งไป-กลับ (BR-003 one-way ⇒ สร้างเป็นคู่); post-function เซ็ต Resolution ตอนเข้า Done (BR-006)
- **Project Roles**: `Admin`, `Manager`, `Member`, `Viewer` (ตาม B7)
- **Issue Link Types**: `Blocks`/`is blocked by`, `Relates`/`relates to`, `Duplicates`/`is duplicated by`, `Clones`/`is cloned by` (FR-021)
- **Priorities**: `Highest`, `High`, `Medium`, `Low`, `Lowest` (default `Medium`)

---

## หมายเหตุเวอร์ชันเอกสาร

- **v0.2** (16 ก.ค. 2026): เติม B6 ที่ค้าง, เพิ่ม **B7 Permission Matrix**, **Part C Traceability**, **Part D (D2 Error Catalog, D3 Seed)** ให้ traceability กลับมาครบ + ปิดช่องอ้างอิงจาก `03`/`05`; sync **BR-004/OQ-1** ให้ตรง decision MVP (1 active sprint/board)

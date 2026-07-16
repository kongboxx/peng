# แพลนเอง (Peng) — Architecture & Structure Design

### Next.js + MongoDB | เอกสารออกแบบโครงสร้างระบบ (ยังไม่เขียนโค้ดจริง)

> ต่อยอดจาก `02_PlanFlow_BA_SA_Spec.md` — เอกสารนี้ออกแบบ **git repo structure, สถาปัตยกรรมโค้ด, ระบบ login, และ database** ให้พร้อมก่อนลงมือเขียนจริง
> Stack: Next.js 16 (App Router) + MongoDB | ภาษา: ไทย + ศัพท์เทคนิคอังกฤษ | วันที่: 16 ก.ค. 2026
> **แก้ไข (16 ก.ค. 2026, ตรวจกับ package.json/next docs จริง)**: (1) `proxy.ts` = nodejs runtime ไม่ใช่ edge → ปรับเหตุผลแยก auth §6.1; (2) Tailwind v4 = CSS-first ไม่มี `tailwind.config.ts`; (3) หมายเหตุ scaffold ใช้ `app/` ที่ root ต้องย้ายเข้า `src/`

---

## 1. Tech Stack & เหตุผล

| ชั้น                   | เลือกใช้                                         | เวอร์ชัน (ก.ค. 2026)                   | เหตุผล                                                                                                                                                              |
| ---------------------- | ------------------------------------------------ | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework              | **Next.js (App Router)**                         | 16.2.x (Turbopack default, React 19.2) | Full-stack ในตัวเดียว — UI + API (route handlers) + SSR; App Router เป็นมาตรฐานปัจจุบัน                                                                             |
| ภาษา                   | **TypeScript**                                   | 5.x                                    | type-safety ทั้ง frontend/backend ลดบั๊ก                                                                                                                            |
| Database               | **MongoDB**                                      | 7.x/Atlas                              | document model ยืดหยุ่น เหมาะ issue ที่มี custom field                                                                                                              |
| ODM                    | **Mongoose**                                     | 8.x                                    | schema + validation + hooks + population; คุม data model ชัด                                                                                                        |
| Auth                   | **Auth.js (NextAuth v5)**                        | 5.x                                    | Credentials (email/password) + OAuth (Google) ในตัว; session จัดการให้                                                                                              |
| Validation             | **Zod**                                          | 3.x                                    | ตรวจ input ทั้ง API และ form; แชร์ schema client/server                                                                                                             |
| Data fetching (client) | **TanStack Query**                               | 5.x                                    | cache, optimistic update (จำเป็นสำหรับ drag board)                                                                                                                  |
| State (client)         | **Zustand**                                      | 4.x                                    | state เบา ๆ สำหรับ board/UI                                                                                                                                         |
| UI                     | **Tailwind CSS v4 + shadcn/ui**                  | 4.x                                    | เร็ว, component สำเร็จ — ⚠️ v4 = CSS-first: **ไม่มี `tailwind.config.ts`** ตั้งค่าใน `globals.css` (`@import "tailwindcss"` + `@theme`) ผ่าน `@tailwindcss/postcss` |
| Drag & Drop            | **@dnd-kit**                                     | -                                      | ลากการ์ด board/backlog + rank                                                                                                                                       |
| Ranking                | **lexorank** (หรือ implement เอง)                | -                                      | จัดลำดับแบบ LexoRank (ตาม spec FR-022)                                                                                                                              |
| Queue/Jobs             | **BullMQ + Redis**                               | -                                      | notification, report calc, rank rebalance, email แบบ async                                                                                                          |
| Charts                 | **Recharts**                                     | -                                      | burndown/velocity/CFD                                                                                                                                               |
| **Real-time**          | **Pusher/Ably** (managed) หรือ Socket.IO service | -                                      | board สด, live update (A2) — WebSocket รันบน Vercel serverless ไม่ได้                                                                                               |
| **Rich text**          | **TipTap** (เก็บเป็น JSON)                       | -                                      | description/comment + @mention (A1)                                                                                                                                 |
| **Storage**            | **S3/R2** + sharp (+ virus scan)                 | -                                      | attachment/preview/thumbnail (A3)                                                                                                                                   |
| **Email**              | **Resend + react-email**                         | -                                      | verify, notification, digest                                                                                                                                        |
| **Search**             | **MongoDB Atlas Search**                         | -                                      | full-text ข้าม issue (A4, เฟส2)                                                                                                                                     |
| **Rate limit**         | **Upstash / Redis ratelimit**                    | -                                      | กัน brute-force auth + spam create                                                                                                                                  |
| **Monitoring**         | **Sentry + pino**                                | -                                      | error tracking + structured log                                                                                                                                     |
| **i18n**               | **next-intl**                                    | -                                      | ไทย/อังกฤษ + timezone (C1, เฟส2)                                                                                                                                    |
| Test                   | **Vitest + Playwright**                          | -                                      | unit + e2e                                                                                                                                                          |

> รายละเอียดเหตุผลของกลุ่มที่เพิ่ม (real-time/editor/storage/email/search) ดู `04_PlanFlow_Gap_Roadmap_and_Stack.md` ส่วนที่ 4
> หมายเหตุ Next.js 16 (ยืนยันกับ `node_modules/next/dist/docs` + `package.json` = next 16.2.10 / react 19.2.4, 16 ก.ค. 2026):
>
> - ไฟล์ middleware เดิม (`middleware.ts`) เปลี่ยนชื่อเป็น **`proxy.ts`** — เอกสารนี้ใช้ชื่อใหม่
> - ⚠️ **`proxy.ts` รันบน `nodejs` runtime ไม่ใช่ edge** (Next 16: edge **ไม่รองรับ** ใน proxy) — ต่างจาก middleware เดิม ดูผลกับเหตุผลการแยก auth ในส่วนที่ 6.1

---

## 2. High-level Architecture

```mermaid
flowchart TD
    subgraph Client["Browser (React 19 / RSC)"]
        UI[Pages + Components]
        RQ[TanStack Query cache]
    end
    subgraph Next["Next.js App (Vercel/Node)"]
        direction TB
        MW[proxy.ts - auth guard]
        RH[Route Handlers /api/*]
        SA[Server Actions]
        SVC[Service Layer - business logic]
        REPO[Data Layer - Mongoose models]
        AUTH[Auth.js v5]
    end
    DB[(MongoDB Atlas<br/>+ Atlas Search)]
    REDIS[(Redis)]
    WORKER[Worker process<br/>BullMQ consumers]
    RT[Real-time<br/>Pusher/Ably]
    STORE[(S3/R2 storage)]
    OAUTH[Google OAuth]
    MAIL[Email - Resend]

    UI --> RQ --> RH
    UI --> SA
    RT -. live update .-> UI
    MW -. protect .-> RH
    MW -. protect .-> SA
    RH --> SVC
    SA --> SVC
    AUTH --> REPO
    SVC --> REPO --> DB
    SVC --> STORE
    SVC --> RT
    SVC -- enqueue --> REDIS --> WORKER
    WORKER --> REPO
    WORKER --> MAIL
    WORKER --> RT
    AUTH --> OAUTH
```

**หลักการแบ่งชั้น (layering)** — บังคับให้ business logic อยู่ที่ **Service Layer** ชั้นเดียว ไม่กระจายใน route/component:

1. **Presentation** (`app/`, `components/`) — UI + form; ไม่แตะ DB ตรง
2. **API / Server Actions** (`app/api/`, `app/**/actions.ts`) — รับ request, auth check, validate (Zod), เรียก service
3. **Service Layer** (`src/server/services/`) — business rules (BR-xxx), orchestration, transaction
4. **Data Layer** (`src/server/models/`, `repositories/`) — Mongoose models + query
5. **Cross-cutting** (`src/server/auth/`, `lib/`) — auth, logging, error, rank, permission

> กฎ: component **ห้าม** import Mongoose model ตรง; ต้องผ่าน service/action เสมอ (กันรั่ว logic + secret ลง client)

---

## 3. Git Repo Structure (full-feature)

โครงเดี่ยว (single Next.js app) — เพียงพอสำหรับ scope นี้ ไม่ต้อง monorepo

> หมายเหตุ: scaffold ปัจจุบันวาง `app/` ไว้ที่ **root** (ไม่มี `src/`) — โครงด้านล่างตั้งใจใช้ `src/` ต้องย้าย `app/` เข้า `src/app/` (หรือ scaffold ใหม่ด้วย `create-next-app --src-dir`)

```
peng/
├── .github/
│   └── workflows/
│       ├── ci.yml                  # lint + typecheck + test
│       └── deploy.yml
├── .husky/                         # git hooks (pre-commit: lint-staged)
├── public/                         # static assets
├── src/
│   ├── app/                        # ===== App Router =====
│   │   ├── (marketing)/            # route group: landing (public)
│   │   │   └── page.tsx
│   │   ├── (auth)/                 # route group: หน้า auth (public)
│   │   │   ├── login/page.tsx
│   │   │   ├── register/page.tsx
│   │   │   └── layout.tsx
│   │   ├── (app)/                  # route group: หลัง login (protected)
│   │   │   ├── layout.tsx          # sidebar + guard
│   │   │   ├── dashboard/page.tsx
│   │   │   ├── projects/
│   │   │   │   ├── page.tsx                 # list projects
│   │   │   │   └── [projectKey]/
│   │   │   │       ├── board/page.tsx
│   │   │   │       ├── backlog/page.tsx
│   │   │   │       ├── roadmap/page.tsx
│   │   │   │       ├── reports/page.tsx
│   │   │   │       ├── issues/[issueKey]/page.tsx
│   │   │   │       ├── settings/page.tsx    # workflow, members, components
│   │   │   │       └── actions.ts           # server actions ของ project
│   │   │   ├── search/page.tsx              # JQL-like
│   │   │   └── admin/                       # org-level admin
│   │   │       ├── users/page.tsx
│   │   │       └── settings/page.tsx
│   │   ├── api/                    # ===== Route Handlers (REST) =====
│   │   │   ├── auth/[...nextauth]/route.ts  # Auth.js handler
│   │   │   ├── projects/route.ts
│   │   │   ├── projects/[key]/route.ts
│   │   │   ├── issues/route.ts
│   │   │   ├── issues/[key]/route.ts
│   │   │   ├── issues/[key]/transitions/route.ts
│   │   │   ├── issues/[key]/rank/route.ts
│   │   │   ├── issues/[key]/comments/route.ts
│   │   │   ├── issues/[key]/worklogs/route.ts
│   │   │   ├── issues/[key]/links/route.ts
│   │   │   ├── issues/[key]/attachments/route.ts
│   │   │   ├── uploads/presign/route.ts        # presigned URL (A3)
│   │   │   ├── realtime/auth/route.ts          # Pusher private channel auth (A2)
│   │   │   ├── notifications/route.ts
│   │   │   ├── sprints/route.ts
│   │   │   ├── sprints/[id]/complete/route.ts
│   │   │   ├── boards/[id]/route.ts
│   │   │   ├── reports/burndown/route.ts
│   │   │   ├── reports/velocity/route.ts
│   │   │   ├── filters/route.ts
│   │   │   └── webhooks/route.ts            # (เฟสหลัง)
│   │   ├── layout.tsx              # root layout + providers
│   │   ├── globals.css
│   │   └── error.tsx / not-found.tsx
│   │
│   ├── components/                 # ===== UI components =====
│   │   ├── ui/                     # shadcn primitives (button, dialog, ...)
│   │   ├── board/                  # BoardColumn, IssueCard, Swimlane
│   │   ├── editor/                 # RichTextEditor (TipTap) + MentionList
│   │   ├── issue/                  # IssueForm, IssueDetail, CommentList
│   │   ├── backlog/ roadmap/ reports/
│   │   └── layout/                 # Sidebar, Topbar, ProjectSwitcher
│   │
│   ├── features/                  # (ทางเลือก) จัดโค้ด client แบบ feature-based
│   │   ├── issues/ board/ sprints/ ...  # hooks + query + types ต่อ feature
│   │
│   ├── server/                    # ===== โค้ดฝั่ง server เท่านั้น =====
│   │   ├── db/
│   │   │   ├── connect.ts          # mongoose connection (cached)
│   │   │   └── mongoClient.ts      # MongoClient สำหรับ Auth.js adapter
│   │   ├── models/                 # Mongoose schemas (ดูส่วนที่ 5)
│   │   │   ├── user.model.ts
│   │   │   ├── organization.model.ts
│   │   │   ├── project.model.ts
│   │   │   ├── workflow.model.ts
│   │   │   ├── board.model.ts
│   │   │   ├── sprint.model.ts
│   │   │   ├── issue.model.ts
│   │   │   ├── comment.model.ts
│   │   │   ├── activityLog.model.ts
│   │   │   ├── statusHistory.model.ts
│   │   │   ├── worklog.model.ts
│   │   │   ├── attachment.model.ts
│   │   │   ├── issueLink.model.ts  # + issueLinkType
│   │   │   ├── notification.model.ts
│   │   │   ├── savedFilter.model.ts
│   │   │   ├── counter.model.ts    # ออก issue key
│   │   │   └── index.ts
│   │   ├── services/               # ===== business logic (BR-xxx) =====
│   │   │   ├── issue.service.ts
│   │   │   ├── transition.service.ts
│   │   │   ├── sprint.service.ts
│   │   │   ├── rank.service.ts     # LexoRank
│   │   │   ├── report.service.ts
│   │   │   ├── permission.service.ts
│   │   │   ├── notification.service.ts
│   │   │   ├── search.service.ts   # Atlas Search (เฟส2)
│   │   │   └── jql.service.ts      # parse query → mongo filter
│   │   ├── realtime/               # ===== live update (A2) =====
│   │   │   └── publisher.ts        # ยิง event ไป Pusher/Ably (board/issue channel)
│   │   ├── jobs/                   # ===== BullMQ =====
│   │   │   ├── queues.ts           # นิยาม queue (notification, report, rank, email)
│   │   │   ├── workers/            # consumer แต่ละ queue (รันแยก process)
│   │   │   │   ├── notification.worker.ts
│   │   │   │   ├── report.worker.ts
│   │   │   │   └── email.worker.ts
│   │   │   └── index.ts            # entrypoint worker (`node worker.js`)
│   │   ├── storage/                # ===== attachment (A3) =====
│   │   │   └── s3.ts               # presigned URL + sharp thumbnail
│   │   ├── auth/
│   │   │   ├── auth.ts             # NextAuth() instance (handlers, auth, signIn)
│   │   │   ├── auth.config.ts      # config ที่ไม่พึ่ง DB (ใช้ใน proxy.ts)
│   │   │   └── rbac.ts             # requireRole(), can()
│   │   ├── validation/             # Zod schemas (แชร์ client)
│   │   │   ├── issue.schema.ts
│   │   │   └── auth.schema.ts
│   │   └── errors/
│   │       └── AppError.ts         # error catalog (D2 ใน spec)
│   │
│   ├── lib/                       # utilities ที่ใช้ได้ 2 ฝั่ง
│   │   ├── api-client.ts / fetcher.ts
│   │   ├── constants.ts
│   │   └── utils.ts
│   ├── hooks/                     # react hooks (useIssues, useBoard, ...)
│   ├── types/                     # shared TypeScript types
│   └── proxy.ts                   # (เดิม middleware.ts) auth guard
│
├── emails/                        # react-email templates (verify, notify, digest)
├── messages/                      # i18n: th.json, en.json (next-intl)
├── scripts/
│   ├── seed.ts                    # seed workflow/roles/issue types (D3)
│   └── migrate/                   # migration scripts (versioned)
├── tests/
│   ├── unit/  integration/  e2e/
├── docker-compose.yml             # mongo (replica set) + redis สำหรับ dev
├── .env.example
├── .env.local                     # (gitignore)
├── next.config.ts
├── tsconfig.json
├── postcss.config.mjs             # @tailwindcss/postcss (Tailwind v4 — ไม่มี tailwind.config.ts)
├── vitest.config.ts
├── eslint.config.mjs
├── .prettierrc
├── package.json
└── README.md
```

**เหตุผลของโครงนี้**

- `src/server/**` แยกชัด → import จาก client ไม่ได้ (กัน secret/logic รั่ว) ใช้ `import "server-only"` การันตี
- **Route groups** `(auth)` / `(app)` / `(marketing)` แยก layout + guard โดยไม่กระทบ URL
- **Service layer แยกจาก route** → ทดสอบ business rule เป็น unit ได้โดยไม่ต้องมี HTTP
- `models/` เก็บ Mongoose ทั้งหมดในที่เดียว = single source of truth ของ data

---

## 4. Naming & Conventions (สั้น ๆ ให้ทีมทำตรงกัน)

- ไฟล์ model: `*.model.ts`, service: `*.service.ts`, schema (zod): `*.schema.ts`
- Collection ใน Mongo: พหูพจน์ตัวเล็ก (`issues`, `projects`)
- API: REST + kebab/lowercase, เวอร์ชันผ่าน prefix `/api/` (เพิ่ม `/api/v1` เมื่อเปิด public)
- Response error: รูปแบบเดียว `{ error: { code, message, field? } }` (ตาม D2)
- ทุก server action/route: **auth check → zod validate → service → return** (ลำดับคงที่)
- Commit: Conventional Commits (`feat:`, `fix:`) + husky + lint-staged

---

## 5. Database Design (MongoDB)

### 5.1 หลักการ Embed vs Reference

MongoDB ไม่ใช่ relational — ต้องตัดสินใจว่าอะไร **ฝัง (embed)** อะไร **อ้างอิง (reference)** หลักที่ใช้:

- **Embed** เมื่อ: อ่านมาด้วยกันเสมอ, จำนวนจำกัด (bounded), ไม่ต้อง query ข้ามเอกสาร
- **Reference** เมื่อ: โตไม่จำกัด (unbounded), ต้อง query/รายงานแยก, ใช้ซ้ำหลายที่

| ข้อมูล                                    | วิธี                                                      | เหตุผล                              |
| ----------------------------------------- | --------------------------------------------------------- | ----------------------------------- |
| Workflow (status + transition) ใน Project | **Embed** ใน `projects` หรือ `workflows` เอกสารเดียว      | อ่านมาพร้อม project เสมอ, จำนวนน้อย |
| Board columns + config                    | **Embed** ใน `boards`                                     | bounded, อ่านพร้อม board            |
| Labels, Components (ค่าที่ตั้งไว้)        | **Embed** ใน `projects`                                   | รายการสั้น                          |
| Issue → labels/components ที่เลือก        | **Embed array of id/string** ใน `issues`                  | อ่านพร้อม issue                     |
| Custom field values                       | **Embed** `customFields` (object) ใน `issues`             | ยืดหยุ่น, อ่านพร้อม issue           |
| **Comments**                              | **Reference** (collection แยก `comments`)                 | โตไม่จำกัด, มี pagination           |
| **Activity log / Status history**         | **Reference** (แยก)                                       | โตเร็วมาก, ใช้ทำ report             |
| **Worklog**                               | **Reference** (แยก)                                       | โตได้เรื่อย ๆ                       |
| Attachments (metadata)                    | **Reference** (แยก) หรือ embed array สั้น                 | ไฟล์จริงอยู่ S3                     |
| Issue links                               | **Reference** (collection `issueLinks`)                   | ความสัมพันธ์ many-to-many           |
| Sprint                                    | **Reference** (`sprints`), issue เก็บ `sprintId`          | query issue ตาม sprint              |
| Project membership (role)                 | **Embed** `members[]` ใน `projects` (bounded ต่อ project) | อ่านพร้อม project, ใช้เช็คสิทธิ์    |

> กติกาสำคัญ (ตาม spec): **status history / activity log ต้องแยก collection และเขียนทุกครั้ง** ห้าม embed เพราะ unbounded และเป็นหัวใจของ report ย้อนหลัง

### 5.2 Collections

**`users`** (Auth.js จัดการบางส่วน + field เสริม)

```
_id, name, email (unique), emailVerified, image,
passwordHash (bcrypt, เฉพาะ credentials), isActive,
createdAt, updatedAt
```

index: `{ email: 1 } unique`

**`accounts`, `sessions`, `verification_tokens`** — สร้างโดย @auth/mongodb-adapter (OAuth linking) — ไม่ต้องออกแบบเอง

**`organizations`**

```
_id, name, slug (unique), ownerId, createdAt
```

> **MVP = single organization**: ยังเก็บ `orgId` ทุก collection ไว้เผื่ออนาคต แต่ไม่ต้องทำหน้าจอจัดการ org / multi-tenant จนกว่าจะตอบ OQ-3 ว่าทำ SaaS

**`projects`**

```
_id, orgId, key (unique เช่น "PENG"), name, description, leadId,
members: [{ userId, roleId }],                 // embed (RBAC)
components: [{ _id, name, defaultAssigneeId }], // embed
versions:   [{ _id, name, released, releaseDate }],
labels: [string],
workflow: {                                     // ★ MVP: embed ตรงนี้ (1 project = 1 workflow)
  statuses:    [{ _id, name, category:'TODO'|'IN_PROGRESS'|'DONE', order }],
  transitions: [{ _id, name, fromStatusId|null, toStatusId, condition }]
},
issueTypes: [{ _id, name, level, icon }],       // Epic/Story/Task/Bug/Subtask
counter: number,                                 // running no. ของ issue key
deletedAt, createdAt, updatedAt
```

index: `{ key: 1 } unique`, `{ orgId: 1 }`, `{ "members.userId": 1 }`

> **workflow — decisive**: MVP ให้ **embed workflow ใน project** (ง่ายสุด: 1 project ใช้ 1 workflow) — คอลเลกชัน `workflows` แยกไว้ทำ **เฟส 2** ตอนทำ config scheme ที่ reuse ข้าม project (FR-023) เท่านั้น อย่าทำแยกตั้งแต่ MVP

**`boards`**

```
_id, projectId, name, type: 'SCRUM'|'KANBAN',
columns: [{ _id, name, statusIds: [], wipLimit }],
swimlaneBy: 'assignee'|'epic'|'none',
filterId (ref savedFilter) | null,               // เฟส2: board backed by filter (FR-024)
createdAt
```

> **board — decisive**: MVP ให้ board แสดง **issue ทั้งหมดของ project นั้น** (ไม่ต้องมี saved filter) — `filterId` (board backed by filter) เป็นเฟส 2

**`sprints`**

```
_id, boardId, projectId, name, goal,
state: 'FUTURE'|'ACTIVE'|'CLOSED',
startDate, endDate, completedAt,
committedPoints, completedPoints                  // snapshot ตอนปิด (velocity)
```

index: `{ boardId: 1, state: 1 }`

**`issues`** (เอกสารหลัก)

```
_id, projectId, key (unique เช่น "PENG-101"),
typeId, summary, description,
statusId, statusCategory (denormalize เพื่อ query board เร็ว),
resolution, resolvedAt,
priority, assigneeId, reporterId,
parentId (ref issues, null ถ้าเป็น top),
sprintId (ref, null = backlog),
storyPoints, rank (string LexoRank),
labels: [string], componentIds: [id],
customFields: { <fieldId>: value },
originalEstimate, remainingEstimate,             // time tracking
watchers: [userId],
version (int, optimistic lock, BR-011),
deletedAt, dueDate, createdAt, updatedAt
```

index หลัก:

- `{ key: 1 } unique`
- `{ projectId: 1, statusId: 1 }` — board
- `{ sprintId: 1 }` — sprint/backlog
- `{ projectId: 1, rank: 1 }` — จัดลำดับ backlog
- `{ assigneeId: 1 }`, `{ parentId: 1 }`
- `{ projectId: 1, "labels": 1 }`, text index บน summary/description (search)

**`comments`** — `_id, issueId, authorId, body, mentions:[userId], createdAt, updatedAt` — index `{ issueId: 1, createdAt: -1 }`

**`statusHistory`** — `_id, issueId, sprintId, fromStatusId, toStatusId, actorId, changedAt` — index `{ issueId: 1 }`, `{ sprintId: 1, changedAt: 1 }` (หัวใจของ burndown)

**`activityLogs`** — `_id, issueId, actorId, field, oldValue, newValue, createdAt` — index `{ issueId: 1, createdAt: -1 }`

**`worklogs`** — `_id, issueId, authorId, timeSpentSeconds, startedAt, comment` — index `{ issueId: 1 }`

**`attachments`** — `_id, issueId, uploaderId, fileName, mimeType, size, storageKey (S3), thumbnailKey, createdAt` — index `{ issueId: 1 }` (ไฟล์จริงอยู่ S3/R2, เก็บแค่ metadata)

**`issueLinks`** — `_id, sourceIssueId, targetIssueId, linkTypeId, createdAt` — index `{ sourceIssueId: 1 }`, `{ targetIssueId: 1 }`

**`issueLinkTypes`** — `_id, orgId, name, inward, outward` (blocks/relates/duplicates/clones)

**`savedFilters`** — `_id, ownerId, name, jql, sharedWith:[{roleId|groupId|userId}]`

**`notifications`** — `_id, recipientId, event, issueId, readAt, createdAt` — index `{ recipientId: 1, readAt: 1 }`

**`counters`** — `_id (=projectKey), seq` — ใช้ออก issue key แบบ atomic

### 5.3 Issue Key แบบ atomic (BR-001)

ใช้ `findOneAndUpdate` กับ `$inc` บน `counters` ในหนึ่ง operation → กันเลขชนกันแม้มี concurrent create:

```
seq = counters.findOneAndUpdate(
  { _id: projectKey }, { $inc: { seq: 1 } },
  { upsert: true, returnDocument: 'after' }
).seq
key = `${projectKey}-${seq}`
```

### 5.4 Optimistic Locking (BR-011)

ทุก update issue ส่ง `version` ล่าสุดมาด้วย → `updateOne({ _id, version }, { $set:{...}, $inc:{version:1} })` ถ้า matchedCount=0 = มีคนแก้ก่อน → คืน `409 CONFLICT`

### 5.5 Transaction

งานที่แตะหลาย collection พร้อมกัน (เช่น transition = update issue + insert statusHistory + insert activityLog) ควรห่อด้วย **multi-document transaction** (ต้องเป็น replica set / Atlas) เพื่อคง consistency

### 5.6 ERD (MongoDB view — reference relations)

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ PROJECTS : owns
    ORGANIZATIONS ||--o{ USERS : members
    PROJECTS ||--o{ ISSUES : contains
    PROJECTS ||--o{ BOARDS : has
    PROJECTS ||--o{ SPRINTS : has
    PROJECTS ||--o{ WORKFLOWS : uses
    BOARDS ||--o{ SPRINTS : groups
    ISSUES ||--o{ COMMENTS : has
    ISSUES ||--o{ STATUSHISTORY : logs
    ISSUES ||--o{ ACTIVITYLOGS : logs
    ISSUES ||--o{ WORKLOGS : has
    ISSUES ||--o{ ISSUELINKS : source
    ISSUES }o--o| ISSUES : parent
    ISSUES }o--o| SPRINTS : in
    USERS ||--o{ COMMENTS : writes
    USERS ||--o{ NOTIFICATIONS : receives
    SAVEDFILTERS }o--|| USERS : owns
    COUNTERS ||--|| PROJECTS : keygen
```

> เอกสารที่ embed (workflow statuses/transitions, board columns, project members, custom fields) ไม่แสดงเป็น entity แยกใน ERD นี้เพราะฝังอยู่ในเอกสารแม่

---

## 6. ระบบ Login (Auth.js v5)

### 6.1 การตัดสินใจหลัก

- **Providers**: `Credentials` (email/password) + `Google` OAuth (ตอบ OQ-4)
- **Session strategy = `jwt`** — บังคับ เพราะ Credentials provider ใช้ database session ไม่ได้ (ข้อจำกัด Auth.js)
- **Password**: hash ด้วย **bcrypt** (cost 12) เก็บใน `users.passwordHash`
- **Adapter**: `@auth/mongodb-adapter` สำหรับ OAuth account linking (สร้าง `accounts`/`sessions`) — Credentials ไม่ผ่าน adapter
- **Mongoose + adapter อยู่ร่วมกัน**: adapter ต้องการ `MongoClient` ที่ connect แล้ว → แชร์ client ตัวเดียวกับ Mongoose ผ่าน `mongoose.connection.getClient()` หรือเปิด `MongoClient` แยกใน `mongoClient.ts` (แนะนำแยก promise แบบ cached กัน hot-reload สร้างซ้ำ)

### 6.2 ไฟล์ที่เกี่ยวข้อง

```
src/server/auth/auth.config.ts   # providers, pages, callbacks (adapter-free, ไม่ import mongoose)
src/server/auth/auth.ts          # NextAuth(authConfig + adapter) → export { handlers, auth, signIn, signOut }
src/app/api/auth/[...nextauth]/route.ts   # export handlers.GET/POST
src/proxy.ts                     # ใช้ auth.config (ไม่มี DB) เพื่อ guard route
src/server/auth/rbac.ts          # requireRole / can (per-project)
src/server/validation/auth.schema.ts      # zod: register/login
src/app/(auth)/login|register    # หน้า UI + server action
```

> เหตุผลที่แยก `auth.config.ts` กับ `auth.ts` (แก้ให้ตรง Next 16): `proxy.ts` รันบน **`nodejs` runtime** (ไม่ใช่ edge) — ทางเทคนิคจึง import Mongoose ได้ แต่ **ไม่ควร** query DB ทุก request ที่ proxy (ช้า + ผูก adapter กับ guard) → คงหลักแยก: `auth.config.ts` = config ที่ไม่พึ่ง DB/adapter ใช้ guard เบา ๆ ใน proxy, ส่วน adapter + `authorize` ที่ query DB อยู่ใน `auth.ts` ตามแนว Auth.js v5 (การแยกนี้ยังจำเป็น แม้เหตุผลเดิมเรื่อง edge จะไม่ใช้กับ Next 16 แล้ว)

### 6.3 Auth Flow (email/password)

```mermaid
sequenceDiagram
    actor U as User
    participant P as Login Page
    participant A as Auth.js (authorize)
    participant DB as MongoDB (users)
    U->>P: กรอก email + password
    P->>A: signIn('credentials', {...})
    A->>DB: findOne({ email })
    DB-->>A: user + passwordHash
    A->>A: bcrypt.compare(password, hash)
    alt ไม่ตรง / ไม่พบ user
        A-->>P: error → "อีเมลหรือรหัสผ่านไม่ถูกต้อง"
    else ตรง
        A->>A: สร้าง JWT (sub=userId, ใส่ orgId)
        A-->>U: set session cookie (httpOnly)
        U->>P: redirect → /dashboard
    end
```

- **register**: server action → zod validate → เช็คอีเมลซ้ำ → `bcrypt.hash` → insert `users` → signIn ต่อ
- **Google OAuth**: กดปุ่ม → Google consent → adapter สร้าง/link `accounts` + `users` → JWT

### 6.4 JWT & Session callbacks

- `jwt` callback: ใส่ `userId`, `defaultOrgId` ลง token ครั้งแรก
- `session` callback: expose `session.user.id`, `orgId` ให้ server ใช้
- **ไม่** ยัด role ทั้งหมดลง JWT (role เป็น per-project และเปลี่ยนได้) → เช็คสิทธิ์ตอน request จาก `projects.members`

### 6.5 RBAC (สิทธิ์ตาม spec B7)

สิทธิ์เป็น **per-project** ไม่ใช่ global → ตรวจตอน request:

```
// rbac.ts (pseudo)
requireProjectRole(userId, projectKey, minRole)
  → โหลด project.members หา role ของ user
  → เทียบ role hierarchy: Admin > Manager > Member > Viewer
  → ไม่ผ่าน → throw AppError(403, 'FORBIDDEN')
```

- ทุก route handler/action ที่แตะข้อมูล project เรียก `requireProjectRole` ก่อนเสมอ
- Org-level admin (จัดการ user/workflow) เช็คจาก org role แยก
- **Permission matrix** (spec B7) แปลงเป็นตาราง constant `PERMISSIONS[action][role] = boolean` เพื่อ `can(user, action, project)`

### 6.6 Route Protection (`proxy.ts`)

- Matcher ครอบ `(app)/**` และ `/api/**` (ยกเว้น `/api/auth`)
- ไม่มี session → redirect `/login` (สำหรับ page) หรือ `401` (สำหรับ api)
- ตรวจสิทธิ์ละเอียด (per-project) ทำที่ service layer ไม่ใช่ที่ proxy (proxy แค่กันคนไม่ล็อกอิน)

---

## 7. API Route Map (สรุป)

| Method           | Endpoint                                                 | Service                           | สิทธิ์ขั้นต่ำ             |
| ---------------- | -------------------------------------------------------- | --------------------------------- | ------------------------- |
| POST             | `/api/auth/*`                                            | Auth.js                           | public                    |
| GET/POST         | `/api/projects`                                          | project                           | Member/Admin(create)      |
| GET/PATCH/DELETE | `/api/projects/[key]`                                    | project                           | ตาม action                |
| GET/POST         | `/api/issues`                                            | issue                             | Member                    |
| GET/PATCH/DELETE | `/api/issues/[key]`                                      | issue                             | Member (แก้), Manager(ลบ) |
| POST             | `/api/issues/[key]/transitions`                          | transition                        | Member                    |
| PATCH            | `/api/issues/[key]/rank`                                 | rank                              | Member                    |
| POST             | `/api/issues/[key]/comments`                             | comment/notify                    | Member                    |
| POST             | `/api/issues/[key]/worklogs`                             | worklog                           | Member                    |
| POST/DELETE      | `/api/issues/[key]/attachments` · `/api/uploads/presign` | storage                           | Member                    |
| POST             | `/api/realtime/auth`                                     | realtime (Pusher private channel) | authenticated             |
| GET/PATCH        | `/api/notifications`                                     | notification                      | authenticated             |
| POST/DELETE      | `/api/issues/[key]/links`                                | issue                             | Member                    |
| POST             | `/api/sprints` · `/api/sprints/[id]/complete`            | sprint                            | Manager                   |
| GET              | `/api/reports/burndown` · `/velocity`                    | report                            | Member                    |
| GET/POST         | `/api/filters`                                           | jql                               | Member                    |

ทุก endpoint: **auth → zod → permission → service → response** และ error ตาม catalog (400/401/403/404/409/422)

---

## 8. Environment Variables (`.env.example`)

```
# App
NODE_ENV=development
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Auth.js
AUTH_SECRET=              # openssl rand -base64 32
AUTH_URL=http://localhost:3000
AUTH_GOOGLE_ID=
AUTH_GOOGLE_SECRET=

# MongoDB
MONGODB_URI=mongodb://localhost:27017/peng
MONGODB_DB=peng

# Redis (jobs + rate limit)
REDIS_URL=redis://localhost:6379

# Storage (attachments)
S3_ENDPOINT= / S3_BUCKET= / S3_KEY= / S3_SECRET=

# Real-time (เลือกอย่างใดอย่างหนึ่ง)
PUSHER_APP_ID= / PUSHER_KEY= / PUSHER_SECRET= / PUSHER_CLUSTER=
NEXT_PUBLIC_PUSHER_KEY=          # client-safe

# Email
RESEND_API_KEY=
EMAIL_FROM=no-reply@peng.app

# Monitoring
SENTRY_DSN=
```

> `AUTH_SECRET`, `MONGODB_URI`, `*_SECRET` = server-only ห้ามขึ้นต้น `NEXT_PUBLIC_`

---

## 9. Security Checklist

- Password: bcrypt cost≥12; ไม่เคยส่ง `passwordHash` ออก API
- Cookie: httpOnly + secure + sameSite (Auth.js default)
- ทุก input ผ่าน **Zod** ทั้ง body/query/params
- Rate limit บน `/api/auth` และ endpoint สร้างข้อมูล (Upstash/Redis)
- ตรวจสิทธิ์ที่ **server** ทุกครั้ง — อย่าเชื่อ client
- ป้องกัน NoSQL injection: ใช้ Mongoose schema + cast; ไม่ส่ง object จาก query ตรงเข้า filter
- CSRF: server actions มี built-in; REST ใช้ same-site cookie + origin check
- Audit: เขียน `activityLogs` ทุกการเปลี่ยนแปลงสำคัญ
- Secrets เฉพาะ env; เปิด Dependabot/`npm audit` ใน CI

---

## 10. Dev Tooling & Quality

- **ESLint + Prettier + TypeScript strict** — `eslint.config.mjs`
- **Husky + lint-staged** — pre-commit lint/format; commit-msg = Conventional Commits
- **Vitest** unit (service/rank/jql), **Playwright** e2e (login, create issue, drag)
- **docker-compose.yml** — mongo (replica set 1 node เพื่อใช้ transaction) + redis สำหรับ dev
- **CI (`ci.yml`)**: install → typecheck → lint → test บนทุก PR

---

## 11. Deployment

```mermaid
flowchart TD
    U[Browser] -->|HTTPS| V[Next.js App<br/>Vercel / Node container]
    PU[Pusher/Ably<br/>managed real-time] -->|WebSocket push| U
    V -->|driver| ATLAS[(MongoDB Atlas<br/>replica set + Search)]
    V -->|enqueue| RDS[(Redis<br/>Upstash/managed)]
    V --> S3[(S3 / R2)]
    V -->|server-side trigger| PU
    W[Worker container<br/>BullMQ - แยก process] -->|consume| RDS
    W --> ATLAS
    W --> RESEND[Resend email]
    W --> PU
    V -. errors .-> SENTRY[Sentry]
    W -. errors .-> SENTRY
```

- **App**: Vercel (Next.js native) หรือ Docker + Node บน VM/K8s
- **Worker แยก container/process** จาก app — Vercel serverless รัน long-running worker ไม่ได้ (ใช้ Railway/Render/Fly/VM)
- **Real-time แยกจาก app**: WebSocket ระยะยาวไม่รันบน Vercel serverless → ใช้ managed (Pusher/Ably) หรือ Socket.IO service แยก
- **DB**: MongoDB Atlas (replica set — จำเป็นสำหรับ transaction + Atlas Search + backup)
- **Redis**: managed (Upstash/Redis Cloud) ใช้ทั้ง jobs และ rate limit
- **Env**: dev / staging / prod แยก cluster + secret
- **Migration**: รัน `scripts/migrate/*` ก่อน deploy (versioned)
- **Observability**: pino (structured log) + Sentry (error) + Atlas metrics

> **จุดตัดสินใจ deployment**: เพราะมี worker + real-time ที่รันบน serverless ไม่ได้ ถ้าเลือก Vercel ต้องมี container เสริม (worker + optional socket service) หรือย้ายทั้งหมดไป container platform เดียว (Railway/Render/Fly/K8s) — ควรตัดสินใจก่อนเริ่ม

---

## 12. ขั้นตอนเริ่มโปรเจกต์ (เมื่อพร้อมเขียนโค้ด)

```
1. npx create-next-app@latest peng --ts --app --tailwind --eslint
2. npm i mongoose next-auth@beta @auth/mongodb-adapter bcryptjs zod \
        @tanstack/react-query zustand @dnd-kit/core lexorank recharts
   # กลุ่มที่เพิ่ม (ตามเฟส): @tiptap/react pusher pusher-js bullmq ioredis \
   #        resend react-email @aws-sdk/client-s3 sharp next-intl @sentry/nextjs pino
3. ตั้ง .env.local (จาก .env.example)
4. วางโครง src/ ตามส่วนที่ 3
5. server/db/connect.ts + models/ ตามส่วนที่ 5
6. server/auth/ (auth.config + auth + rbac) ตามส่วนที่ 6
7. scripts/seed.ts → seed workflow/roles/issueTypes/linkTypes
8. เริ่มฟีเจอร์ตาม MVP เฟส 1 ใน spec (Auth→Project→Issue→Board→Transition→Permission)
```

---

## 13. ข้อเสนอแนะเพิ่มเติม

- **เริ่มจาก MVP เฟส 1** (ตาม spec) — อย่าเขียนครบ 30 FR รอบเดียว
- **denormalize `statusCategory` ลง issue** — ทำให้ query board/report เร็วโดยไม่ต้อง join workflow
- **statusHistory ตั้งแต่ commit แรก** — ย้อนหลังไม่ได้ถ้าลืม (หนี้ที่แก้ยากสุด)
- **ใช้ transaction** กับ transition/sprint-close เพื่อกันข้อมูลครึ่ง ๆ
- **แยก `auth.config.ts`** ให้ adapter-free (ไม่พึ่ง DB) ตั้งแต่ต้น — แก้ทีหลังเจ็บ (หมายเหตุ: proxy ใน Next 16 = nodejs ไม่ใช่ edge)
- เลี่ยง over-embed: comment/log/worklog แยก collection เสมอ (unbounded)
- ทำ **seed + docker-compose** ให้ dev ใหม่ start ได้ใน 1 คำสั่ง

---

## แหล่งอ้างอิง (Sources)

- [Next.js 16 / current version — Next.js Blog](https://nextjs.org/blog)
- [Next.js current stable 16.2.x (2026) — abhs.in](https://abhs.in/blog/nextjs-current-version-march-2026-stable-release-whats-new)
- [Upgrading: Version 16 (proxy.ts) — Next.js Docs](https://nextjs.org/docs/app/guides/upgrading/version-16)
- [Auth.js — MongoDB Adapter](https://authjs.dev/getting-started/adapters/mongodb)
- [Auth.js — Migrating to v5](https://authjs.dev/getting-started/migrating-to-v5)
- [MongoDB Adapter + CredentialsProvider (JWT session) — DEV](https://dev.to/aaronaira/how-to-use-mongodb-adapter-with-credentialsprovider-in-nextauth-48hh)
- [Auth.js v5 with Next.js 16 Guide (2026) — DEV](https://dev.to/huangyongshan46a11y/authjs-v5-with-nextjs-16-the-complete-authentication-guide-2026-2lg)

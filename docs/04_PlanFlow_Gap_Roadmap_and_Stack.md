# แพลนเอง (Peng) — Feature Gap, Roadmap & Stack Assessment

### เอกสารเสริม: ต้องมีอะไรอีกถึงจะ "เหมือน Jira" + stack พอไหม

> ต่อยอดจาก `02_...Spec`, `03_...Architecture` — เอกสารนี้ประเมินช่องว่างฟีเจอร์เทียบ Jira, จัด roadmap เป็นเฟส, และประเมินว่า tech stack ปัจจุบันพอไหม/ควรเพิ่มอะไร
> วันที่: 16 ก.ค. 2026

---

## 1. สรุปคำตัดสิน (Verdict)

- โครงที่ออกแบบไว้ **พอสำหรับ MVP ที่ "รู้สึกเหมือน Jira"** ในแกนวางแผน/ติดตามงาน
- **ยังไม่เทียบเท่า Jira เต็มตัว** — ขาดอยู่ 3 กลุ่ม (A/B/C ด้านล่าง)
- **Stack ปัจจุบันพอสำหรับ MVP** แต่ต้องเสริมอีก ~7 หมวดเมื่อไปถึงฟีเจอร์กลุ่ม A/B (ดูส่วนที่ 4)
- กลยุทธ์: build MVP ก่อน → เติมกลุ่ม A (ที่กระทบสถาปัตยกรรม) เร็ว → แล้วค่อย B/C

---

## 2. Feature Gap Analysis (เทียบ Jira)

### กลุ่ม A — จำเป็นแม้ใน MVP ที่ดี (ออกแบบไว้ตื้นไป ต้องลงรายละเอียด)

| #   | ฟีเจอร์ที่ขาด                                     | ทำไมสำคัญ                        | กระทบสถาปัตยกรรมตั้งแต่ต้นไหม                  |
| --- | ------------------------------------------------- | -------------------------------- | ---------------------------------------------- |
| A1  | Rich text editor (mention, code, image, /command) | description/comment เป็นหัวใจ UX | ✅ เลือก editor + รูปแบบเก็บ (JSON) ตั้งแต่ต้น |
| A2  | Real-time board updates                           | หลายคนลากการ์ดพร้อมกัน           | ✅ ต้องมี WebSocket/SSE layer                  |
| A3  | Attachment pipeline (upload/preview/limit/scan)   | งานจริงต้องแนบไฟล์               | ✅ storage + signed URL                        |
| A4  | Full-text search ที่ scale                        | ค้นหาข้าม issue เป็นแสน          | ✅ วาง search index ล่วงหน้า                   |
| A5  | Pagination + list virtualization                  | board/backlog พันใบไม่ค้าง       | ⚠️ ทำตั้งแต่ component แรก                     |

### กลุ่ม B — ทำให้ "เป็น Jira จริง ๆ" (หลัง MVP)

| #   | ฟีเจอร์                                                              | หมายเหตุ                     |
| --- | -------------------------------------------------------------------- | ---------------------------- |
| B1  | Automation engine (trigger→condition→action)                         | คุณค่าหลักของ Jira (FR-030)  |
| B2  | Dashboard + gadget หลายชนิด + email subscription                     | FR-012 ขยาย                  |
| B3  | Custom field หลายชนิด + field context ต่อ type/project               | FR-019 ขยาย                  |
| B4  | Email integration (สร้าง/ตอบ issue ทางอีเมล, digest)                 | -                            |
| B5  | Import/Export (CSV, backup/restore, migrate)                         | onboarding จากเครื่องมือเดิม |
| B6  | Notification preferences ราย user (mute/digest)                      | เสริม notification scheme    |
| B7  | Rollup: epic progress, story point ของ subtask, sprint/team capacity | -                            |

### กลุ่ม C — Product/Ops ที่มองข้ามไม่ได้

| #   | เรื่อง                                       | ผูกกับ            |
| --- | -------------------------------------------- | ----------------- |
| C1  | i18n + timezone (วันที่/sprint/report)       | OQ-7              |
| C2  | Accessibility (a11y) + keyboard shortcuts    | จุดเด่น Jira      |
| C3  | Mobile responsive                            | -                 |
| C4  | Rate limiting + API token/PAT (external API) | security          |
| C5  | Multi-tenant + billing (ถ้าเป็น SaaS)        | OQ-3              |
| C6  | PDPA / right to be forgotten                 | มีข้อมูลส่วนบุคคล |
| C7  | Performance: aggregation report + caching    | scale             |

---

## 3. Roadmap เป็นเฟส

```mermaid
flowchart LR
    M[MVP เฟส1<br/>แกน Jira ใช้ได้จริง] --> P2[เฟส2<br/>เหมือน Jira มากขึ้น]
    P2 --> P3[เฟส3 / v2<br/>enterprise/ops]
```

**MVP (เฟส 1) — ปล่อยให้ใช้จริงก่อน**
Auth + Project + Issue + Hierarchy + Workflow/Transition + Board(Kanban/Scrum) + Backlog + Sprint + Permission(RBAC) + Comment + Activity/Status history + Ranking
➕ ดึงกลุ่ม A เข้ามาบางส่วน: **A1 rich text (พื้นฐาน), A2 real-time board, A3 attachment, A5 virtualization** — เพราะกระทบสถาปัตยกรรม แก้ทีหลังแพง
(FR-001..008, 014, 016, 017, 018, 022)

**เฟส 2 — เพิ่มความเป็น Jira**
Reports(burndown/velocity/CFD) + JQL search + A4 full-text + Roadmap + Notification + Dashboard + Label/Component + Issue links + Board filter + B3 custom fields + B7 rollup
(FR-009..013, 015, 020, 021, 024, 025)

**เฟส 3 / v2 — enterprise & ops**
Automation(B1) + Email integration(B4) + Import/Export(B5) + Config schemes(FR-023) + Bulk ops(FR-027) + Webhooks/public API(FR-028) + Issue security(FR-029) + Worklog(FR-026) + C-group ทั้งหมด (multi-tenant/billing, PDPA tooling)

---

## 4. Stack Assessment — พอไหม / ควรมีอะไร

### 4.1 Stack ปัจจุบันครอบอะไรได้แล้ว

Next.js 16 + Mongoose + MongoDB + Auth.js + Zod + TanStack Query + Zustand + Tailwind/shadcn + @dnd-kit + lexorank + Recharts + Vitest/Playwright
→ **พอสำหรับ MVP แกนหลักทั้งหมด** (CRUD, board, sprint, auth, permission, report พื้นฐาน)

### 4.2 ที่ "ขาด" ใน stack — ต้องเพิ่มเมื่อทำกลุ่ม A/B

| ความสามารถ                 | Stack ปัจจุบันทำได้ไหม | ควรเพิ่ม (ตัวเลือก)                                                                        | เฟส              |
| -------------------------- | ---------------------- | ------------------------------------------------------------------------------------------ | ---------------- |
| **Real-time (A2)**         | ❌ ไม่มี               | Pusher/Ably (managed, ง่ายสุด) · หรือ self-host Socket.IO/SSE                              | MVP              |
| **Rich text editor (A1)**  | ❌                     | **TipTap** (แนะนำ), Lexical, BlockNote — เก็บเป็น JSON                                     | MVP              |
| **Attachment (A3)**        | ⚠️ ต้องต่อเอง          | S3/R2 + presigned URL + sharp (thumbnail) + ClamAV/สแกน                                    | MVP              |
| **Full-text search (A4)**  | ⚠️ text index พื้นฐาน  | **MongoDB Atlas Search** (ใช้ cluster เดิม, แนะนำ) · Typesense/Meilisearch · Elasticsearch | เฟส2             |
| **Background jobs**        | ❌                     | **BullMQ + Redis** (notification, report, rank rebalance, email)                           | MVP→2            |
| **Email ส่ง (A/B)**        | ❌                     | **Resend** + **react-email** (แนะนำ) · Postmark · SES                                      | MVP(auth mail)→2 |
| **Rate limiting (C4)**     | ❌                     | **Upstash Redis ratelimit** · หรือใช้ Redis เดิม                                           | MVP              |
| **i18n (C1)**              | ❌                     | **next-intl** (App Router) · หรือ next-i18next                                             | เฟส2             |
| **Error/monitoring**       | ❌                     | **Sentry** + **pino** (structured log)                                                     | MVP              |
| **Feature flags / config** | ❌                     | Unleash · หรือ collection config เอง                                                       | เฟส2             |
| **Analytics (product)**    | ❌                     | PostHog (optional)                                                                         | เฟส2             |
| **Billing (C5)**           | ❌                     | Stripe (เฉพาะถ้าเป็น SaaS)                                                                 | เฟส3             |

### 4.3 หมายเหตุ/ข้อควรระวังเรื่อง stack

- **MongoDB ต้องเป็น replica set / Atlas** ตั้งแต่ MVP — เพราะ **transaction** (transition, sprint-close) และ **Atlas Search** ต้องการ ไม่ใช่ standalone
- **Real-time กับ Vercel serverless เข้ากันไม่ดี** — WebSocket ระยะยาวรันบน serverless ไม่ได้ ⇒ ใช้ managed (Pusher/Ably) หรือแยก service (Node + Socket.IO บน VM) ควรตัดสินใจตั้งแต่ต้นเพราะกระทบ deployment
- **Background worker** ต้องเป็น process แยกจาก Next.js (BullMQ worker) — วาง deployment ไว้ล่วงหน้า
- **Rich text**: อย่าเก็บเป็น HTML ดิบ (XSS) — เก็บ JSON ของ editor แล้ว render + sanitize; ต้องมี @mention resolver ผูก userId
- ถ้าจะทำ **multi-tenant** (OQ-3) ควรตัดสินใจก่อนลงมือ เพราะกระทบทุก query (ใส่ orgId ทุกที่) และ index

### 4.4 Stack แนะนำ "ฉบับเต็ม" (เมื่อขยายครบ)

```
Core:        Next.js 16 · TypeScript · Mongoose 8 · MongoDB Atlas (replica set)
Auth:        Auth.js v5 (Credentials + Google) · bcrypt
Validation:  Zod
Client data: TanStack Query · Zustand
UI:          Tailwind · shadcn/ui · @dnd-kit · Recharts
Editor:      TipTap (JSON)                         ← เพิ่ม
Real-time:   Pusher/Ably (หรือ Socket.IO service)  ← เพิ่ม
Search:      Atlas Search                          ← เพิ่ม (เฟส2)
Jobs/Queue:  BullMQ + Redis                        ← เพิ่ม
Email:       Resend + react-email                  ← เพิ่ม
Storage:     S3/R2 + sharp (+ virus scan)          ← เพิ่ม
Infra util:  Upstash ratelimit · Sentry · pino     ← เพิ่ม
i18n:        next-intl                             ← เพิ่ม (เฟส2)
Billing:     Stripe (ถ้า SaaS)                      ← เฟส3
Test:        Vitest · Playwright
```

---

## 5. สิ่งที่ควร "ตัดสินใจตอนนี้" ก่อนลงโค้ด (เพราะแก้ทีหลังแพง)

1. **Real-time**: managed (Pusher/Ably) หรือ self-host? → กระทบ deployment ทันที
2. **Multi-tenant หรือไม่** (OQ-3) → กระทบทุก schema/query
3. **Rich text = TipTap JSON** → ล็อกรูปแบบเก็บ description/comment
4. **MongoDB = Atlas/replica set** → เปิด transaction + search ได้
5. **i18n/timezone** ตั้งแต่ต้น → เก็บเวลาเป็น UTC เสมอ, แปลงตอนแสดง
6. **statusHistory + activityLog** เขียนตั้งแต่ commit แรก (ย้ำจาก spec)

---

## 6. สรุปตอบคำถามตรง ๆ

- **"ใช้แค่นี้พอทำเหมือน Jira ไหม?"** → พอเริ่ม MVP ที่เหมือน Jira ในแกนหลัก แต่ต้องเติมกลุ่ม A/B/C ตามเฟสถึงจะเทียบเท่า
- **"stack พอไหม ควรมีอะไร?"** → พอสำหรับ MVP; ต้องเพิ่ม **real-time, rich text, attachment/storage, search, jobs/queue, email, rate-limit, monitoring** (+ i18n, billing ตามเฟส) รายละเอียดตามตาราง 4.2

อยากให้ผมอัปเดต `03_Architecture` ให้รวม stack เพิ่มเติม (real-time, editor, jobs, storage) เข้าไปในโครงเลยไหม — หรือทำ diagram deployment (Vercel + worker + Pusher + Atlas + Redis) ให้เห็นภาพ?

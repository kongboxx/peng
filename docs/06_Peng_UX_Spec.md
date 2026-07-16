# แพลนเอง (Peng) — UX Specification (MVP)

### โครงการใช้งาน (UX) — navigation, flows, interaction, states | ยังไม่แตะ visual/UI

> ต่อยอด B2 Screen/Module ใน `02_PlanFlow_BA_SA_Spec.md` — เอกสารนี้ลงรายละเอียด **UX** (การใช้งาน) ให้ dev สร้างหน้าจอที่ "ใช้ง่าย" ได้ก่อนตัดสินใจเรื่องสี/แบรนด์ (visual UI เลื่อนไปเฟสถัดไป)
> ขอบเขต: **MVP เฟส 1** (Auth → Project → Issue → Board → Backlog/Sprint → Collaboration) | วันที่: 16 ก.ค. 2026
> Wireframe เป็น **low-fi ASCII** (โครง/ลำดับ element เท่านั้น ไม่มีสี/สไตล์) — ใช้ shadcn/ui default ตอน implement

---

## 1. UX Principles (หลักที่ยึดทั้งระบบ)

1. **ลากได้ทุกที่ที่จัดลำดับ/เปลี่ยนสถานะ** — board (เปลี่ยน status), backlog (จัด rank, ย้ายเข้า/ออก sprint) ใช้ drag เป็นหลัก + มี fallback เป็นเมนู (a11y)
2. **Optimistic UI** — การกระทำที่เกิดบ่อย (ลากการ์ด, inline edit, comment) อัปเดตหน้าจอทันที แล้วค่อย sync; ถ้า server ปฏิเสธ (เช่น 403/409) **rollback + แจ้งเหตุ** (ตาม US-003)
3. **แก้ในที่ (inline / side panel)** — เปิด issue เป็น **side panel** ทับ board ได้ ไม่ต้องเด้งออกจาก context (มีปุ่มขยายเต็มหน้า)
4. **สถานะครบทุกหน้าจอ** — ทุก list/board ต้องออกแบบ **empty / loading / error / no-permission** ไม่ใช่แค่ happy path
5. **สิทธิ์ = ซ่อน ไม่ใช่กดแล้วเด้ง error** — ปุ่มที่ role ไม่มีสิทธิ์ (ตาม B7) ให้ **ซ่อน/disable** ล่วงหน้า Viewer เห็นเป็น read-only ทั้งหมด
6. **Keyboard-first สำหรับ power user** — shortcut หลัก (create, search, move) ทำงานได้โดยไม่ต้องเมาส์ (จุดเด่น Jira, ตรงกับ C2 ใน `04`)
7. **feedback ทันทีเสมอ** — ทุก action มี toast/inline result; งาน async (notification, report) บอก "กำลังทำ" ไม่เงียบ

---

## 2. Information Architecture & Navigation

```
┌─ App Shell (หลัง login) ───────────────────────────────────────┐
│ Topbar:  [Peng logo] [Project switcher ▾] ....... [🔍 search] [🔔] [avatar ▾] │
│ ┌─ Sidebar ────────┐ ┌─ Main content (route) ───────────────┐ │
│ │ Dashboard        │ │                                       │ │
│ │ ─ PROJECT ─      │ │   (เปลี่ยนตามเมนูซ้าย)                 │ │
│ │  • Board         │ │                                       │ │
│ │  • Backlog       │ │                                       │ │
│ │  • Roadmap  (ph2)│ │                                       │ │
│ │  • Reports  (ph2)│ │                                       │ │
│ │  • Settings      │ │                                       │ │
│ │ ─ ADMIN ─ (org)  │ │                                       │ │
│ │  • Users         │ │                                       │ │
│ └──────────────────┘ └───────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────┘
```

- **Project switcher** (topbar) = สลับ project เร็ว; เปลี่ยนแล้ว sidebar (Board/Backlog/...) ชี้ project ใหม่
- **เมนูที่เป็นเฟส 2** (Roadmap/Reports) แสดงแบบ **disabled + ป้าย "เร็วๆ นี้"** เพื่อไม่ให้ IA ต้องรื้อทีหลัง
- **Admin** โผล่เฉพาะ org-admin (B7); **Settings** ของ project โผล่เฉพาะ Admin/Manager
- URL: `/projects/{key}/board`, `/backlog`, `/issues/{key}`, `/settings` (ตาม architecture §3)

---

## 3. Key User Flows (MVP)

### F1. สร้าง issue (US-001) — ต้องเร็วสุด

```
กด "+ Create" (ปุ่ม topbar หรือ shortcut C)
  → เปิด modal (ไม่ออกจากหน้าเดิม)
  → เลือก project (default = project ปัจจุบัน) + type + พิมพ์ summary
  → [Create]  → toast "PENG-101 created" + ล้างฟอร์มให้สร้างต่อ (ค้าง modal) หรือปิด
  ✗ summary ว่าง → inline error ใต้ช่อง ไม่ปิด modal (BR ไม่มี key ยัง)
```

> UX สำคัญ: **"Create another" checkbox** ให้สร้างรัวๆ ได้ (คนกรอก backlog ทีละหลายอัน)

### F2. เปลี่ยนสถานะด้วยการลากการ์ด (US-003) — flow ที่ต้อง optimistic

```
ลากการ์ด To Do → In Progress
  → การ์ดย้ายทันที (optimistic) + คอลัมน์ count อัปเดต
  → ยิง POST /transitions เบื้องหลัง
  ✓ 200 → เงียบ (สำเร็จอยู่แล้ว) + real-time push ให้คนอื่นเห็น
  ✗ 403 (condition/permission ไม่ผ่าน) → การ์ด "เด้งกลับ" คอลัมน์เดิม + toast เหตุผล
  ✗ 409 (คนอื่นแก้ก่อน) → refresh การ์ดนั้น + toast "มีการอัปเดต โหลดใหม่แล้ว"
```

### F3. วางแผน + ปิด sprint (US-004, US-005)

```
Backlog → [Create sprint] → ตั้งชื่อ/วันเริ่ม-จบ → ลาก issue เข้าแถบ sprint
  → [Start sprint]  ✗ ถ้ามี active อยู่แล้ว (BR-004, 1/board) → เตือน "ปิดอันเดิมก่อน"
ปิด: [Complete sprint] → ถามปลายทางงานค้าง: (◉ Backlog / ○ Sprint ถัดไป) → ยืนยัน → snapshot velocity
```

### F4. คอมเมนต์ + mention (US-009)

```
หน้า issue → ช่อง comment (rich text) → พิมพ์ "@" → dropdown รายชื่อสมาชิก project → เลือก
  → [Comment] → คอมเมนต์ขึ้นทันที (optimistic) + ผู้ถูก mention/watcher ได้ noti (async)
```

---

## 4. Screen UX + Low-fi Wireframes (MVP)

### S1. Login / Register (M — Auth)

```
        ┌──────────────────────────────┐
        │           Peng               │
        │  ┌────────────────────────┐  │
        │  │ อีเมล                  │  │
        │  └────────────────────────┘  │
        │  ┌────────────────────────┐  │
        │  │ รหัสผ่าน           👁   │  │
        │  └────────────────────────┘  │
        │  [ เข้าสู่ระบบ ]              │
        │  ── หรือ ──                  │
        │  [ 🅖 เข้าสู่ระบบด้วย Google ] │
        │  ยังไม่มีบัญชี? สมัคร         │
        └──────────────────────────────┘
```

- states: กรอกผิด → error ใต้ฟอร์ม "อีเมลหรือรหัสผ่านไม่ถูกต้อง" (ไม่บอกว่าผิดช่องไหน — security); ระหว่างล็อกอิน ปุ่ม = spinner+disabled
- register: เพิ่มช่องชื่อ + ยืนยันรหัสผ่าน; อีเมลซ้ำ → inline error

### S2. Board (M2 — FR-006) ★ หน้าหลัก

```
Board: PROJECT PENG                      [Sprint 5 ▾] [+ Create] [⋯]
Quick filter: [ ผู้รับผิดชอบ ▾ ] [ type ▾ ]        (swimlane: none ▾)
┌── To Do (5) ──┐ ┌ In Progress(3)┐ ┌── Review(2) ─┐ ┌── Done(8) ──┐
│ ┌───────────┐ │ │ ┌──────────┐  │ │ ┌──────────┐ │ │ ┌────────┐  │
│ │PENG-101   │ │ │ │PENG-98   │  │ │ │PENG-95   │ │ │ │PENG-90 │  │
│ │สร้างหน้า...│ │ │ │[Bug] ...│  │ │ │...       │ │ │ │✓ ...   │  │
│ │◔3  👤 AB  │ │ │ │◔5  👤 CD │  │ │ │◔2  👤 -  │ │ │ │        │  │
│ └───────────┘ │ │ └──────────┘  │ │ └──────────┘ │ │ └────────┘  │
│ ┌───────────┐ │ │  (WIP 3/3 ⚠) │ │              │ │             │
│ │PENG-102   │ │ └───────────────┘ └──────────────┘ └─────────────┘
```

- **การ์ด** แสดง: key, summary (ตัด 2 บรรทัด), story points, assignee avatar, type icon, ป้าย label สั้น
- **ลาก** = transition (F2); คอลัมน์ = status ตาม workflow (denormalize `statusCategory` → สีหมวดตอนใส่ theme ทีหลัง)
- **WIP limit** เกิน → เน้นหัวคอลัมน์ + กันลากเข้า (Kanban)
- คลิกการ์ด → เปิด **issue side panel** (S4) ทับด้านขวา
- states: empty column = โครงจางบอก "ลากงานมาที่นี่"; loading = skeleton การ์ด; ทั้ง board ว่าง = "ยังไม่มีงาน — สร้าง issue แรก [+]"
- Viewer: ลากไม่ได้ (การ์ด cursor ปกติ, ไม่มี drag handle)

### S3. Backlog + Sprint (M3 — FR-007,008,022)

```
Backlog: PENG                                           [+ Create]
┌─ Sprint 5  (12 pts) ─ 16–30 ก.ค. ───────── [Start] [⋯] ─┐
│ ⠿ PENG-98  แก้ bug login          [Bug]   ◔5  👤CD      │
│ ⠿ PENG-99  หน้า dashboard          [Story] ◔3  👤--      │
└──────────────────────────────────────────────────────────┘
┌─ Backlog  (34 pts) ──────────────────────────────────────┐
│ ⠿ PENG-101 สร้างหน้า board        [Story] ◔[3]  👤AB     │
│ ⠿ PENG-102 ...                    [Task]  ◔[_]  👤--     │  ← ◔ = inline edit points
│ ⠿ PENG-103 ...                    [Story] ◔[8]  👤--     │
└──────────────────────────────────────────────────────────┘
```

- `⠿` = drag handle → ลากจัด rank (LexoRank) หรือ ลากข้ามกลุ่ม backlog↔sprint
- `◔[ ]` = คลิกใส่ story points ได้ในบรรทัด (inline, ไม่ต้องเปิด issue)
- Start sprint: ถ้ามี active แล้ว → dialog เตือน (BR-004)
- states: backlog ว่าง = "ยังไม่มีงานค้าง"; ไม่มี sprint = แสดงแค่กล่อง Backlog + ปุ่ม [Create sprint]

### S4. Issue Detail (side panel / full page) (M1 — FR-002,014,016)

```
┌─ PENG-101  [⤢ ขยาย] [✕] ─────────────────────────┐
│ [Story ▾]  สร้างหน้า board                        │  ← summary แก้ inline
│ Status: [ In Progress ▾ ]     (ปุ่ม = transition)  │
│ ─────────────────────────────────────────────────│
│ Description                                       │
│ ┌───────────────────────────────────────────────┐ │
│ │ (rich text: bold, code, รูป, @mention)        │ │
│ └───────────────────────────────────────────────┘ │
│ ─────────────────────────────────────────────────│
│ Assignee [👤 AB ▾]  Points [3]  Priority [High ▾] │
│ Parent   [PENG-50 Epic ▾]   Labels [+]            │
│ ─────────────────────────────────────────────────│
│ [ Comments (3) | Activity | Attachments ]         │  ← tabs
│  👤 CD: ปรับ layout แล้วนะ  · 2 ชม.ก่อน            │
│  ┌ พิมพ์ comment... @____              [Comment] ┐│
└───────────────────────────────────────────────────┘
```

- **Status เป็น dropdown** ที่แสดงเฉพาะ transition ที่ทำได้จาก status ปัจจุบัน (ไม่ใช่ทุก status) — สอดคล้อง BR-003
- transition เข้า Done → ถ้าต้องมี Resolution (BR-006) เด้ง mini-dialog ให้เลือกผล
- **Activity tab** = ประวัติจาก `activityLog`/`statusHistory` (US-003,009)
- Viewer: ทุกช่องเป็น read-only, tab comment เห็นแต่พิมพ์ไม่ได้ (ตาม OQ-8)

### S5. Project list / Create (M7 subset — FR-001)

- list = การ์ด/แถว project (key, name, lead, จำนวน issue); ปุ่ม [+ New project] เฉพาะ Admin
- create = ฟอร์ม: name, key (auto-suggest จากชื่อ, ตรวจซ้ำ real-time), lead → สร้างแล้ว seed workflow/board/roles อัตโนมัติ (T2.2)

### S6. Project Settings (M7 — FR-004,017)

- tabs: **Members** (เพิ่ม user + เลือก role ตาม B7), **Components**, **Workflow** (ดู status/transition — แก้แบบเต็มเป็นเฟส 2, MVP แสดง default), **General**
- เฉพาะ Admin/Manager เข้าได้ (guard + ซ่อนเมนู)

### S7. Search (M6 — FR-013, เริ่มแบบ structured ก่อน)

- MVP: **filter bar แบบเลือก** (project/assignee/status/type) → ผลเป็น list; ปุ่ม "Save filter"
- ช่อง raw JQL + saved filter เต็มรูป = เฟส 2 (ซ่อนไว้ก่อน)

---

## 5. Interaction Patterns (รายละเอียดที่ dev ต้องทำเหมือนกันทั้งระบบ)

| Pattern           | กติกา UX                                                                                                                          |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Drag & drop       | มี drag handle ชัด; ระหว่างลากมี placeholder/เงา; drop ไม่ได้ = cursor "ห้าม"; ทุก drag มี fallback เมนู ("Move to ▾") เพื่อ a11y |
| Optimistic update | อัปเดตทันที → sync → rollback เมื่อ error พร้อม toast บอกเหตุ (F2)                                                                |
| Inline edit       | คลิกที่ค่า → กลายเป็น input; Enter/blur = save, Esc = ยกเลิก; แสดง saving indicator เล็กๆ                                         |
| @mention          | พิมพ์ `@` → dropdown กรองสมาชิก **ใน project นั้น**; เลือกแล้วเก็บ userId ไม่ใช่ชื่อ                                              |
| Toast/feedback    | สำเร็จ = toast สั้น 3 วิ; error = toast ค้างจนกด/มีปุ่มลอง; async = "กำลังส่ง..."                                                 |
| Confirm dialog    | เฉพาะ action ทำลาย (ลบ issue/project, close sprint) — พร้อมบอกผลกระทบ                                                             |
| Empty state       | ทุก list บอก "ทำไมว่าง + ปุ่มเริ่ม" ไม่ปล่อยจอเปล่า                                                                               |

### Keyboard shortcuts (MVP ขั้นต่ำ)

`C` = create issue · `/` หรือ `⌘/Ctrl+K` = search · `Esc` = ปิด panel/modal · ลูกศร = เลื่อน card (a11y) · `Enter` = เปิด issue ที่ focus

---

## 6. UI States Matrix (checklist ต่อหน้าจอ)

| Screen       | Loading         | Empty                        | Error                            | No-permission (Viewer/role)  |
| ------------ | --------------- | ---------------------------- | -------------------------------- | ---------------------------- |
| Board        | skeleton การ์ด  | "ลากงานมาที่นี่" ต่อคอลัมน์  | banner + ปุ่มลองใหม่             | ลากไม่ได้, ซ่อน [Create]     |
| Backlog      | skeleton แถว    | "ยังไม่มีงานค้าง"            | banner retry                     | inline edit/drag ปิด         |
| Issue detail | skeleton fields | (n/a)                        | "โหลด issue ไม่ได้"              | ทุกช่อง read-only            |
| Project list | skeleton        | "ยังไม่มีโปรเจกต์ [+ สร้าง]" | banner                           | ซ่อน [+ New] ถ้าไม่ใช่ Admin |
| Search       | spinner         | "ไม่พบผลลัพธ์"               | "query ผิด: ชี้ตำแหน่ง" (US-008) | -                            |

---

## 7. Responsive (desktop-first, รองรับแคบ)

- **Desktop (≥1024px)**: layout เต็มตามข้างบน (sidebar + board หลายคอลัมน์ + side panel)
- **Tablet (768–1023)**: sidebar ยุบเป็นไอคอน; board scroll แนวนอน; issue = panel เต็มความสูง
- **Mobile (<768)**: sidebar เป็น drawer; **board = ทีละคอลัมน์ (swipe เปลี่ยน)**; issue = full page; drag บนมือถือใช้ปุ่ม "Move ▾" แทน

> MVP โฟกัส desktop ให้ดีก่อน แต่**อย่า hardcode ความกว้างคงที่** — เผื่อ responsive ตั้งแต่ layout แรก (A5/C3 ใน `04`)

---

## 8. Accessibility (ขั้นต่ำ MVP — ตรงกับ C2)

- ทุก interactive element เข้าถึงด้วย keyboard + มี focus ring ชัด
- Drag ทุกจุดมี **ทางเลือกไม่ใช้เมาส์** (เมนู Move / ลูกศร)
- สีไม่ใช่ตัวบอกสถานะอย่างเดียว (มี label/ไอคอนกำกับหมวด status)
- รูป/ไอคอนมี aria-label; modal/panel trap focus + Esc ปิดได้
- form error ผูกกับช่อง (aria-describedby) ให้ screen reader อ่านได้

---

## 9. Traceability (UX → spec)

| Screen (นี้)           | Module (B2) | FR                 | US             |
| ---------------------- | ----------- | ------------------ | -------------- |
| S1 Login/Register      | (Auth)      | FR-018             | US-010         |
| S2 Board               | M2          | FR-005,006         | US-003         |
| S3 Backlog+Sprint      | M3          | FR-007,008,022     | US-004,005,006 |
| S4 Issue Detail        | M1          | FR-002,003,014,016 | US-001,002,009 |
| S5 Project list/create | M7          | FR-001             | US-010         |
| S6 Project settings    | M7          | FR-004,017         | US-010         |
| S7 Search              | M6          | FR-013             | US-008         |

---

## 10. สิ่งที่ "เลื่อนไปตอนทำ UI (visual)" — ยังไม่ตัดสินตอนนี้

- ชุดสี/theme (light/dark), typography, spacing scale, แบรนด์/โลโก้
- shadcn theme tokens, ไอคอนเซ็ต, illustration ของ empty state
- micro-interaction/animation (ใส่ทีหลังบน UX โครงนี้ได้เลย ไม่ต้องรื้อ)

> UX โครงนี้ออกแบบให้ **ใส่ visual ทีหลังได้โดยไม่กระทบ flow/โครง component** — เมื่อพร้อมทำ UI ค่อยเปิด `07_UI_Design` แยก

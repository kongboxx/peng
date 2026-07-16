# รายงานวิจัยระบบ Jira — เพื่อใช้ออกแบบ Web Application วางแผนงาน

> เอกสารฉบับนี้สรุปโครงสร้างและฟีเจอร์ของ Jira (Atlassian) อย่างละเอียด เพื่อเป็นฐานความรู้ในการสร้างเว็บแอปพลิเคชันวางแผนงานของคุณเอง
> ภาษา: อธิบายเป็นภาษาไทย คงศัพท์เทคนิค/ชื่อฟิลด์เป็นภาษาอังกฤษ
> วันที่: 16 กรกฎาคม 2026

---

## 1. ภาพรวม Jira คืออะไร

Jira เป็นเครื่องมือ project management และ issue tracking ของบริษัท Atlassian เดิมออกแบบมาสำหรับทีมพัฒนาซอฟต์แวร์ (agile software development) แต่ปัจจุบันใช้วางแผนงานได้ทุกรูปแบบ ทั้ง marketing, HR, operations แนวคิดหลักคือ "ทุกอย่างคือ issue (work item)" — งานทุกชิ้นไม่ว่าจะเป็นฟีเจอร์ บั๊ก หรือ task ย่อย ถูกจัดเก็บเป็น issue ที่มี field มาตรฐานเหมือนกัน แล้วนำมาจัดกลุ่ม จัดลำดับ และติดตามสถานะผ่าน board และ report

จุดแข็งที่ทำให้ Jira เป็นมาตรฐานอุตสาหกรรมคือ ความยืดหยุ่นของ workflow (กำหนดสถานะและการเปลี่ยนสถานะเองได้), ระบบ permission ที่ละเอียด, ภาษาค้นหา JQL ที่ทรงพลัง และ report เชิง agile ที่คำนวณให้อัตโนมัติ สิ่งเหล่านี้คือแกนที่เว็บแอปวางแผนงานควรลอกเลียนแนวคิด

Jira มีให้เลือก 2 ประเภทโปรเจกต์: **Company-managed** (admin ตั้งค่ากลาง ใช้ scheme ร่วมกันหลายโปรเจกต์ เหมาะองค์กรใหญ่) และ **Team-managed** (แต่ละทีมตั้งค่าเองอิสระ เริ่มง่าย) แนวคิดนี้สำคัญเวลาออกแบบว่าจะให้การตั้งค่าเป็นแบบ global หรือ per-project

---

## 2. Core Concepts — โครงสร้างข้อมูลหลัก

### 2.1 Project (โปรเจกต์)

Project คือกล่องบรรจุ issue ที่เกี่ยวข้องกัน มักแทนงานของทีมหนึ่ง ระบบหนึ่ง หรือโครงการหนึ่ง ทุก project มี:

- **Key** — รหัสย่อ เช่น `PENG` ใช้ประกอบเป็นเลข issue (`PENG-101`)
- **Project lead** — ผู้รับผิดชอบหลัก ใช้เป็นค่า default และการแจ้งเตือน
- **Components** — หมวดย่อยภายในโปรเจกต์สำหรับจัดกลุ่ม issue (เช่น Frontend, Backend, Payment)
- **Versions / Releases** — รุ่นของงานที่จะปล่อย ใช้กับฟิลด์ Fix Version / Affects Version

### 2.2 Issue / Work Item (หน่วยงานพื้นฐาน)

Issue คือหน่วยที่เล็กที่สุดของงาน ทุกอย่างใน Jira คือ issue (แม้แต่ subtask ก็เป็น issue ชนิดหนึ่งแต่มีข้อจำกัด) แต่ละ issue มีเลข key ไม่ซ้ำ และมี field ชุดหนึ่งอธิบายรายละเอียด

### 2.3 Issue Types & Hierarchy (ประเภทและลำดับชั้น)

Jira จัดลำดับชั้นงานเป็นแบบ parent-child ชัดเจน — นี่คือหัวใจของการวางแผน:

| ระดับ   | Issue Type  | ความหมาย                                       | เป็น parent ของ   |
| ------- | ----------- | ---------------------------------------------- | ----------------- |
| สูงสุด  | **Epic**    | งานก้อนใหญ่/initiative เช่น ฟีเจอร์ใหม่ทั้งชุด | Story, Task, Bug  |
| กลาง    | **Story**   | ความต้องการที่มองจากมุมผู้ใช้ (user-centric)   | Subtask           |
| กลาง    | **Task**    | งานทั่วไปที่ต้องทำให้เสร็จ                     | Subtask           |
| กลาง    | **Bug**     | ข้อผิดพลาดที่ต้องแก้                           | Subtask           |
| ล่างสุด | **Subtask** | งานย่อยที่ต้องทำเพื่อปิด parent                | ไม่มี (เป็น leaf) |

กติกาลำดับชั้น: Epic เป็น parent ของ Story/Task/Bug ได้ → Story/Task/Bug เป็น parent ของ Subtask ได้ → Subtask เป็น leaf มี child ไม่ได้ (ใน Jira Premium ยังมีระดับเหนือ Epic เช่น Initiative/Theme ผ่าน Advanced Roadmaps แต่ระดับพื้นฐานคือ 3 ชั้นนี้)

### 2.4 Fields (ฟิลด์ของ issue)

Field แบ่งเป็น **system fields** (มีมาให้) และ **custom fields** (ผู้ใช้สร้างเอง) field มาตรฐานที่สำคัญ:

| Field              | ความหมาย                                                    |
| ------------------ | ----------------------------------------------------------- |
| Summary            | หัวข้อสั้น ๆ ของงาน (บังคับ)                                |
| Description        | รายละเอียดเต็ม                                              |
| Issue Type         | ประเภท (Epic/Story/Task/Bug/Subtask)                        |
| Status             | สถานะปัจจุบันใน workflow                                    |
| Priority           | ระดับความเร่งด่วน (Highest/High/Medium/Low/Lowest)          |
| Assignee           | ผู้รับผิดชอบทำงาน                                           |
| Reporter           | ผู้แจ้ง/สร้าง issue                                         |
| Labels             | ป้ายกำกับอิสระ พิมพ์อะไรก็ได้ ไม่ต้องตั้งค่าล่วงหน้า        |
| Components         | หมวดย่อยของโปรเจกต์                                         |
| Fix Version        | รุ่นที่งานนี้จะถูกปล่อย (มีได้หลายค่า)                      |
| Affects Version    | รุ่นที่ได้รับผลกระทบ (สำหรับ bug)                           |
| Story Points       | หน่วยประมาณขนาดงาน (custom field ยอดนิยมใน agile)           |
| Due Date           | วันครบกำหนด                                                 |
| Sprint             | sprint ที่ issue สังกัด                                     |
| Epic Link / Parent | อ้างอิง parent                                              |
| Resolution         | ผลลัพธ์สุดท้าย (Done/Won't Do/Duplicate...) พร้อม timestamp |
| Attachments        | ไฟล์แนบ                                                     |
| Linked Issues      | ความสัมพันธ์กับ issue อื่น (blocks, relates to, duplicates) |

**Custom fields** สำคัญมากในทางปฏิบัติ เพราะทุกทีมมีข้อมูลเฉพาะที่ field มาตรฐานไม่รองรับ เว็บแอปควรออกแบบให้เพิ่ม custom field ต่อโปรเจกต์ได้ (ชนิด text, number, dropdown, date, user picker ฯลฯ)

---

## 3. Workflow — สถานะและการเปลี่ยนสถานะ

Workflow คือกลไกที่ควบคุมว่างานเดินทางผ่านสถานะใดได้บ้าง ประกอบด้วย 3 องค์ประกอบ:

### 3.1 Status (สถานะ)

บอกว่างานอยู่จุดไหนของกระบวนการ สถานะพื้นฐานคือ **To Do → In Progress → Done** แต่สร้างสถานะเองได้ไม่จำกัด (เช่น In Review, Blocked, QA)

### 3.2 Status Category (หมวดสถานะ)

ทุกสถานะ (แม้ที่สร้างเอง) ต้องสังกัด 1 ใน 3 หมวด ซึ่งกำหนดสีอัตโนมัติ:

- **To Do** — สีเทา (ยังไม่เริ่ม)
- **In Progress** — สีน้ำเงิน (กำลังทำ)
- **Done** — สีเขียว (เสร็จแล้ว)

หมวดนี้สำคัญเพราะ report จำนวนมาก (เช่น burndown) ใช้หมวดในการคำนวณว่างานเสร็จหรือยัง

### 3.3 Transition (การเปลี่ยนสถานะ)

Transition คือการกระทำที่ย้ายงานจากสถานะหนึ่งไปอีกสถานะ เป็น **one-way link** — ถ้าต้องการย้ายไป-กลับระหว่างสองสถานะ ต้องสร้าง transition สองอัน ในแต่ละ transition สามารถกำหนด condition (ใครทำได้), validator (ตรวจก่อนย้าย), และ post-function (ทำอะไรหลังย้าย เช่นตั้งค่า Resolution)

### 3.4 Status vs Resolution (จุดที่สับสนบ่อย)

- **Status** = ขั้นตอนปัจจุบันของงาน
- **Resolution** = ผลลัพธ์สุดท้าย (เมื่อไหร่และทำไมงานถูกปิด) เป็น dropdown field พร้อม timestamp

issue ถือว่า "ปิด" อย่างสมบูรณ์เมื่อมี Resolution ไม่ใช่แค่ status เป็น Done การออกแบบผิดจุดนี้ทำให้ report เพี้ยน (เช่นงานที่ reopen แล้วยังมี resolution ค้าง) เว็บแอปควรตั้ง post-function ให้เคลียร์/เซ็ต resolution ตอน transition

---

## 4. Boards — กระดานงาน

Board คือมุมมองภาพของ issue มี 2 แบบหลัก:

### 4.1 Scrum Board

เหมาะกับทีมที่ทำงานเป็นรอบ (sprint) ความยาวคงที่ มีวันเริ่ม-จบชัดเจน ใช้วางแผน release และวัด velocity ทีมดึงงานจาก backlog เข้ามาใน sprint แล้ว move ผ่านคอลัมน์ To Do → In Progress → Done

### 4.2 Kanban Board

เหมาะกับทีมที่ทำงานแบบไหลต่อเนื่อง (continuous flow) ไม่มี deadline แบบ sprint เน้นจำกัดงานที่ทำพร้อมกัน (WIP limit) และดู flow ของงาน

### 4.3 การ map คอลัมน์กับ status

คอลัมน์บน board ผูกกับ status — คอลัมน์ซ้ายสุด = To Do, ขวาสุด = Done การลากการ์ดข้ามคอลัมน์ = การ transition สถานะ นี่คือกลไกที่ report ใช้ตัดสินว่างานอยู่ To Do หรือ Done

---

## 5. Planning — Backlog, Sprint, Roadmap

### 5.1 Backlog

Backlog คือรายการงานทั้งหมดที่ยังไม่เข้า sprint — user story, task, ไอเดีย ทั้งหมด เป็นฐานให้ manager จัดลำดับความสำคัญและวางแผนก่อนเริ่มพัฒนา ทีมลากงานจาก backlog เข้าสู่ sprint

### 5.2 Sprint

Sprint คือรอบงานความยาวคงที่ (มัก 1-4 สัปดาห์) มีเป้าหมาย (sprint goal) วงจรคือ: สร้าง backlog → จัดลำดับ story → เริ่ม sprint → ย้ายงานผ่าน workflow → ปิด sprint (งานที่ไม่เสร็จเด้งกลับ backlog หรือไป sprint ถัดไป)

### 5.3 Roadmap / Timeline

มุมมองระยะยาวแบบ timeline (คล้าย Gantt) แสดง epic และช่วงเวลา รวมถึง dependency ระหว่างงาน ช่วยวางแผนภาพใหญ่ว่างานก้อนไหนทำช่วงไหน Jira Premium มี Advanced Roadmaps ที่รองรับ multi-project planning, capacity, และ scenario planning

### 5.4 Estimation

ทีมกำหนด estimation statistic หนึ่งหน่วย — **Story Points** (นิยมสุด), ชั่วโมง, หรือหน่วย custom — เพื่อให้ report คำนวณสม่ำเสมอ ข้อควรรู้: story points บน subtask ไม่ถูกนับใน burndown จะนับเฉพาะ parent

---

## 6. Reports — รายงานเชิง Agile

Jira คำนวณ report เหล่านี้ให้อัตโนมัติจากข้อมูล issue + การเปลี่ยน status:

| Report                            | แสดงอะไร                                      | คำนวณอย่างไร                                                                                                                       |
| --------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Burndown Chart**                | งานที่เหลือใน sprint เทียบกับเวลา             | แกน X = วันใน sprint, แกน Y = story points/ชั่วโมงที่เหลือ มี ideal line เป็นเส้นตรง งานถือว่า Done เมื่อ status อยู่คอลัมน์ขวาสุด |
| **Velocity Chart**                | story points ที่ทำเสร็จต่อ sprint ข้าม sprint | แท่งเทา = ประมาณการรวมตอนเริ่ม sprint, แท่งเขียว = ที่เสร็จจริงตอนจบ ใช้พยากรณ์ความจุทีม                                           |
| **Cumulative Flow Diagram (CFD)** | จำนวน issue ในแต่ละ status ตามเวลา            | แถบสีซ้อนกันตามช่วงเวลา ดูคอขวด (band ที่กว้างขึ้น = งานติด)                                                                       |
| **Control Chart**                 | เวลา cycle/lead time ของงาน                   | ใช้กับ kanban ดูความสม่ำเสมอของ throughput                                                                                         |
| **Sprint Report**                 | สรุป sprint ที่จบ                             | งานที่ commit vs เสร็จ vs ตกไป                                                                                                     |
| **Epic Burndown**                 | ความคืบหน้าของ epic ข้ามหลาย sprint           | เหลืองานอีกกี่ sprint จะปิด epic                                                                                                   |

**หลักสำคัญ**: report ทั้งหมดพึ่งข้อมูล 2 อย่าง — (1) estimation statistic ที่สม่ำเสมอ และ (2) ประวัติการเปลี่ยน status (status change history) เว็บแอปต้องเก็บ log ทุกครั้งที่ status เปลี่ยน พร้อม timestamp ไม่งั้นทำ report ย้อนหลังไม่ได้

---

## 7. JQL — Jira Query Language

JQL คือภาษาค้นหาที่ทรงพลังของ Jira ช่วยกรอง issue ตามเงื่อนไขซับซ้อน โครงสร้าง 1 clause = **field + operator + value/function**

**Fields ที่ค้นได้**: project, status, assignee, reporter, priority, type, labels, component, sprint, created, updated, due, resolved, fixVersion, "Epic Link", text, และ custom fields

**Operators**: `=` `!=` `>` `<` `>=` `<=` `~` (contains) `!~` `IN` `NOT IN` `IS` `IS NOT` และตัวพิเศษเชิงประวัติ `WAS` `WAS IN` `CHANGED`

**Logical**: `AND` `OR` `NOT` และ `ORDER BY`

ตัวอย่าง:

```sql
-- งานของฉันที่ยังไม่เสร็จ เรียงตามความเร่งด่วน
assignee = currentUser() AND status != Done ORDER BY priority DESC

-- งานในโปรเจกต์ Marketing เรียงใหม่ล่าสุดก่อน
project = "Marketing" ORDER BY created DESC

-- งานที่เคย Resolved แต่ถูกเปิดใหม่
status WAS "Resolved" AND status = "Open"

-- งานที่ status เปลี่ยนภายใน 1 สัปดาห์
status CHANGED AFTER -1w

-- หา issue ที่มีคำว่า login ในหัวข้อ
summary ~ "login"
```

การรองรับ query ภาษานี้คือสิ่งที่ทำให้ Jira สร้าง saved filter, dashboard gadget และ board ที่ยืดหยุ่นได้ เว็บแอปควรมี query engine (อาจเริ่มจาก filter แบบ structured ก่อนค่อยทำ query string)

---

## 8. Permissions — สิทธิ์การเข้าถึง

Jira แยกการจัดการสิทธิ์เป็นชั้น ๆ เพื่อให้จัดการหลายโปรเจกต์ได้ง่าย:

### 8.1 Permission Scheme

ชุดการจับคู่ระหว่าง "permission" กับ "user/group/role" ทุกโปรเจกต์มี permission scheme หนึ่งชุด และ scheme เดียวใช้กับหลายโปรเจกต์ได้ (ไม่ต้องตั้งทีละโปรเจกต์)

### 8.2 Project Role

ตำแหน่งที่ตั้งชื่อภายในโปรเจกต์ เช่น Administrator, Developer, Viewer — เป็น **project-specific** (เป็น Developer ใน Project A ไม่ได้แปลว่าเป็น Developer ใน Project B) role ใช้อ้างใน permission scheme, notification scheme, issue security

### 8.3 Group

กลุ่มผู้ใช้ระดับ global ใช้จัดการ permission ข้ามหลายโปรเจกต์และการแจ้งเตือน เหมาะกับ identity management

### 8.4 Notification Scheme

กำหนดว่าเหตุการณ์ใด (สร้าง issue, comment, เปลี่ยน status) ส่งแจ้งเตือนถึงใคร (reporter, assignee, watcher, role, group)

**Best practice**: ให้สิทธิ์ผ่าน **role** เป็นหลัก (จัดการ/ตรวจสอบง่าย) ใช้ group สำหรับ identity หลีกเลี่ยงการให้สิทธิ์ราย user โดยตรง — แนวคิดนี้ควรนำมาใช้ในเว็บแอปตั้งแต่ต้น

---

## 9. Collaboration — การทำงานร่วมกัน

- **Comments** — คอมเมนต์ในแต่ละ issue รองรับ mention (@user), rich text; ตั้ง visibility ตาม role ได้
- **Attachments** — แนบไฟล์/ภาพหน้าจอ
- **Watchers** — ผู้ติดตาม issue จะได้รับ notification
- **@Mention & Notification** — แจ้งเตือนผ่านเหตุการณ์ต่าง ๆ ตาม notification scheme
- **Activity / History log** — บันทึกทุกการเปลี่ยนแปลงของ field พร้อม timestamp และผู้ทำ (สำคัญมากทั้งเพื่อ audit และเพื่อ report)
- **Worklog** — บันทึกเวลาที่ใช้ทำงานจริง (time tracking) เทียบกับ estimate

---

## 10. Integrations — การเชื่อมต่อ

Jira เชื่อมกับเครื่องมือ dev เช่น Bitbucket, GitHub, GitLab และ CI/CD ทำให้ commit, pull request, deployment ปรากฏอัตโนมัติใน issue นอกจากนี้ยังมี REST API ครบถ้วนและ marketplace ของ plugin เว็บแอปควรออกแบบ REST API ให้ครบตั้งแต่ต้นเพื่อรองรับการต่อยอด

---

## 11. องค์ประกอบเชิงลึกเพิ่มเติม (Config layer & ฟีเจอร์ที่มักมองข้าม)

ส่วนนี้เติมประเด็นที่สำคัญต่อการสร้างระบบจริงแต่มักถูกมองข้ามในภาพรวมทั่วไป

### 11.1 Issue Link Types (ความสัมพันธ์ระหว่าง issue)

นอกจากลำดับชั้น parent-child แล้ว issue เชื่อมกันแบบแนวราบได้ผ่าน link type ซึ่งมาเป็นคู่ (มีทิศทางกลับ):

- **blocks / is blocked by** — A บล็อก B = ต้องปิด A ก่อนจึงปิด B ได้ (สำคัญมากต่อ dependency/roadmap)
- **relates to** — เกี่ยวข้องกันแบบทั่วไป ไม่ระบุชนิด
- **duplicates / is duplicated by** — เป็นเรื่องซ้ำกัน
- **clones / is cloned by** — คัดลอกมาแต่ติดตามแยกกัน

การสร้าง link type เองได้ และ JQL ค้นได้ (`issueLinkType`) — dependency บน roadmap ควรใช้ blocks เป็นฐาน

### 11.2 Configuration & Schemes (ชั้นตั้งค่าที่ผูกกับโปรเจกต์)

หัวใจความยืดหยุ่นของ Jira คือแนวคิด "scheme" — ชุดตั้งค่าที่สร้างครั้งเดียวแล้วผูกกับหลายโปรเจกต์ได้:

- **Workflow Scheme** — จับคู่ issue type กับ workflow ที่ใช้
- **Issue Type Scheme** — กำหนดว่าโปรเจกต์นี้มี issue type อะไรบ้าง
- **Screen & Screen Scheme** — กำหนดว่าตอน create/edit/view แสดง field อะไรบ้าง และคนละหน้าจอต่อการกระทำได้
- **Field Configuration** — กำหนดว่า field ไหน required/hidden และคำอธิบาย
- **Permission Scheme** — สิทธิ์ (ดูข้อ 8)
- **Notification Scheme** — event → ผู้รับ (ดู 11.4)

แนวคิดนี้ทำให้ตั้งค่ามาตรฐานองค์กรได้โดยไม่ต้องทำซ้ำทุกโปรเจกต์ เว็บแอปควรออกแบบให้ config เป็น entity แยกที่ reference ได้ ไม่ใช่ hardcode ต่อโปรเจกต์

### 11.3 Ranking — LexoRank (กลไกการจัดลำดับ)

การลากจัดลำดับใน backlog/board ไม่ได้เก็บเป็นเลข index (ซึ่งต้องรีเลขทั้งชุดเมื่อแทรก) แต่ Jira ใช้ **LexoRank** — เก็บลำดับเป็น "string" ในฟิลด์เดียวชื่อ Rank โดยใช้ตัวอักษร+ตัวเลข ทำให้แทรกงานระหว่างสองรายการได้โดยหาค่า string ที่อยู่ตรงกลาง โดยไม่ต้องแก้รายการอื่น เมื่อ string ยาวขึ้นมากจึงค่อย "rebalance" เว็บแอปควรใช้แนวทางเดียวกัน (มี library เช่น lexorank) แทนการใช้ integer position

### 11.4 Notification Events (เหตุการณ์ที่ยิงแจ้งเตือน)

Notification scheme ผูก event กับผู้รับ event มาตรฐาน เช่น: Issue Created, Issue Updated, Issue Assigned, Issue Resolved/Closed/Reopened, Comment Added/Edited, Worklog Updated, Issue Moved ผู้รับระบุเป็น: Reporter, Current Assignee, Watchers, Project Role, Group, Single User

### 11.5 Versions / Releases & Components

- **Version (Release)** — รุ่นของงาน มีสถานะ (unreleased/released/archived) และวัน release; issue ผูกผ่าน Fix Version; มี Release/Version report ดูความพร้อมปล่อยรุ่น
- **Component** — หมวดย่อยในโปรเจกต์ ตั้ง default assignee ต่อ component ได้ ใช้กระจายงานอัตโนมัติ

### 11.6 Board Filter (board มาจาก filter)

สิ่งที่ปรากฏบน board ถูกกำหนดด้วย **saved filter (JQL)** เบื้องหลัง ไม่ใช่ผูกกับโปรเจกต์ตรง ๆ ทำให้ board รวม issue จากหลายโปรเจกต์ได้ board ยังตั้งค่า column mapping, swimlanes (จัดกลุ่มแถวตาม assignee/epic/query), quick filters และ WIP limit

### 11.7 Time Tracking / Worklog

แต่ละ issue มี Original Estimate, Remaining Estimate และ worklog (log เวลาที่ทำจริงพร้อมวันที่/คำอธิบาย) ระบบคำนวณ progress bar estimate vs spent — จำเป็นถ้าต้องการรายงานชั่วโมงงาน

### 11.8 Dashboards, Gadgets & Saved Filters

- **Saved Filter** — เก็บ JQL ไว้ใช้ซ้ำ + แชร์ตาม role/group; เป็นฐานของ board, dashboard, subscription
- **Dashboard** — หน้ารวม gadget (widget) เช่น filter results, pie chart, burndown, assigned to me; แชร์ได้; ตั้ง subscription ส่งอีเมลตามเวลา

### 11.9 Bulk Operations

แก้ไขหลาย issue พร้อมกันจากผล filter — transition, edit field, move, delete, ลบ/เพิ่ม label เป็นชุด จำเป็นสำหรับงาน admin จริง

### 11.10 Automation & Webhooks & REST API

- **Automation Rules** — trigger (create/update/transition/schedule) → condition → action (assign, comment, transition, สร้าง subtask) แบบ no-code
- **Webhooks** — ยิง HTTP ไปปลายทางเมื่อเกิด event (create/update/transition)
- **REST API** — ครอบคลุมทุก entity เป็นฐานของ integration และ app

### 11.11 Issue Security & Global vs Project Permission

- **Global permissions** — สิทธิ์ระดับระบบ (เช่น administer Jira, สร้าง project)
- **Project permissions** — ผ่าน permission scheme (ดูข้อ 8)
- **Issue Security Level** — จำกัดการมองเห็น issue รายตัวให้เฉพาะ role/group/user ที่ระบุ (เช่น issue ลับ)

---

## 12. สรุปสิ่งที่ต้องลอกมาสร้างเว็บแอปวางแผนงาน

จากทั้งหมด องค์ประกอบขั้นต่ำที่ทำให้ระบบวางแผนงานแบบ Jira ทำงานได้:

1. **โครงสร้างข้อมูล**: Project → Issue (มี Issue Type + Fields) → ลำดับชั้น Epic/Story-Task-Bug/Subtask
2. **Workflow engine**: Status + Status Category + Transition (กำหนดเองได้) + Resolution
3. **Board**: Kanban/Scrum ที่ map คอลัมน์กับ status และลากการ์ดเพื่อ transition
4. **Planning**: Backlog + Sprint + Roadmap/Timeline + Estimation (Story Points)
5. **Reports**: Burndown, Velocity, CFD — พึ่ง status change history + estimation
6. **Search**: filter/JQL-like query + saved filter
7. **Permission**: Role-based ต่อโปรเจกต์ + scheme ที่ใช้ซ้ำได้
8. **Collaboration**: comment, attachment, watcher, notification, activity log
9. **REST API + audit/history log** ตั้งแต่วันแรก

ข้อผิดพลาดที่ต้องระวัง: ถ้าไม่เก็บ **status change history** และ **activity log** ตั้งแต่ต้น จะทำ report ย้อนหลังและ audit ไม่ได้เลย — นี่คือหนี้ทางเทคนิคที่แก้ทีหลังยากที่สุด

---

## แหล่งอ้างอิง (Sources)

- [What are work types? (issue types) — Atlassian Support](https://support.atlassian.com/jira-cloud-administration/docs/what-are-issue-types/)
- [Jira Issue Types: A Complete Guide for 2026 — Atlassian Community](https://community.atlassian.com/forums/App-Central-articles/Jira-Issue-Types-A-Complete-Guide-for-2026/ba-p/2928042)
- [Epic vs Story vs Task — TitanApps](https://titanapps.io/blog/epic-vs-story-vs-task)
- [What is a workflow status? — Atlassian Support](https://support.atlassian.com/jira-cloud-administration/docs/what-is-a-workflow-status/)
- [Understanding Jira Issue Statuses — HeroCoders](https://www.herocoders.com/blog/understanding-jira-issue-statuses)
- [Status vs Resolution in Jira — Medium](https://medium.com/@potemcam/status-vs-resolution-in-jira-whats-the-difference-94052881b55d)
- [Introduction to Jira Workflows — Atlassian](https://www.atlassian.com/software/jira/guides/workflows/overview)
- [Elevate Agile Project Management With Jira — Atlassian](https://www.atlassian.com/software/jira/agile)
- [Your Guide to Using Scrum and Kanban Jira Boards — Easy Agile](https://www.easyagile.com/blog/your-guide-to-using-scrum-and-kanban-jira-boards)
- [Agile Burndown Chart Tutorial — Atlassian](https://www.atlassian.com/agile/tutorials/burndown-charts)
- [View and understand the velocity chart — Atlassian Support](https://support.atlassian.com/jira-software-cloud/docs/view-and-understand-the-velocity-chart/)
- [Jira Scrum Reports Explained (2026) — Grandia Solutions](https://grandiasolutions.com/jira-scrum-reports/)
- [JQL operators — Atlassian Support](https://support.atlassian.com/jira-software-cloud/docs/jql-operators/)
- [JQL Cheat Sheet — Atlassian](https://www.atlassian.com/software/jira/guides/jql/cheat-sheet)
- [What are permission schemes in Jira? — Atlassian Support](https://support.atlassian.com/jira-cloud-administration/docs/what-are-permission-schemes-in-jira/)
- [Jira Roles & Permissions Guide — TitanApps](https://titanapps.io/blog/jira-roles-permissions-guide)
- [Managing project permissions — Atlassian Documentation](https://confluence.atlassian.com/adminjiraserver/managing-project-permissions-938847145.html)
- [Jira Linked Issues Options: When to Use Each Link Type — ONES](https://ones.com/blog/jira-linked-issues-options-when-to-use-each-link-type/)
- [Managing LexoRank — Atlassian Documentation](https://confluence.atlassian.com/adminjiraserver/managing-lexorank-938847803.html)
- [How does Jira issue ranking work? — Strategy for Jira](https://www.jirastrategy.com/how-does-jira-issue-ranking-work/)
- [Project screens, schemes and fields — Atlassian Documentation](https://confluence.atlassian.com/adminjiraserver0816/project-screens-schemes-and-fields-1063164465.html)
- [Jira Webhooks Setup Guide — InventiveHQ](https://inventivehq.com/blog/jira-webhooks-guide)

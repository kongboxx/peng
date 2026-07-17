# Custom Fields — Design

วันที่: 2026-07-17
สถานะ: อนุมัติ (พร้อมเขียน implementation plan)

## เป้าหมาย

ให้แต่ละโปรเจกต์นิยาม "ฟิลด์กำหนดเอง" (custom field) ของตัวเองได้ แล้วฟิลด์เหล่านั้น
โผล่บนฟอร์มสร้าง issue, หน้ารายละเอียด issue (แก้ inline ได้), และใช้กรองในหน้า
ค้นหาขั้นสูง `/search` — ให้ความรู้สึกเหมือน custom field ของ Jira ในสโคปที่ทำได้จริงในเครื่อง

## การตัดสินใจที่ยืนยันแล้ว

1. **ขอบเขตนิยาม:** ระดับโปรเจกต์ — ฟิลด์ 1 ชุดต่อโปรเจกต์ ใช้ร่วมกันทุก issue type
2. **ชนิดฟิลด์ (6):** `text` · `number` · `select` · `multiselect` · `checkbox` · `date`
3. **การกรอง:** เฉพาะหน้า `/search` (ต่อยอด advanced search เดิม) — ไม่แตะ board filter
4. **required:** รองรับ (ฟิลด์ที่ตั้ง required ว่าง = บันทึกไม่ได้ ตรวจทั้ง client + server)

## 1. Data model

### 1.1 `Project.customFields[]` (embedded — ตามแบบ components/versions/issueTypes)

```ts
type CustomFieldType =
  "text" | "number" | "select" | "multiselect" | "checkbox" | "date";

interface ICustomFieldOption {
  _id: Types.ObjectId;
  label: string; // ป้ายที่แสดง (แก้ได้ภายหลัง)
}

interface ICustomFieldDef {
  _id: Types.ObjectId;
  name: string; // ชื่อฟิลด์ที่แสดง
  type: CustomFieldType;
  required: boolean; // default false
  options: ICustomFieldOption[]; // เฉพาะ select/multiselect; นอกนั้น []
  order: number; // ลำดับการแสดง
}
```

- เพิ่ม schema `customFieldOptionSchema`, `customFieldDefSchema`, และ path
  `customFields: { type: [customFieldDefSchema], default: [] }` บน `projectSchema`
- interface `IProject` เพิ่ม `customFields: ICustomFieldDef[]`

### 1.2 `Issue.customFields` (ค่าที่กรอก — Mixed bag keyed by field `_id`)

```ts
// key = fieldDef._id.toString(), value ตามชนิด:
//   text        -> string
//   number      -> number
//   date        -> Date (เก็บ ISO, ส่งออก .toISOString())
//   checkbox    -> boolean
//   select      -> string   (option._id)
//   multiselect -> string[] (option._id[])
customFields?: Record<string, unknown>;
```

- schema: `customFields: { type: Schema.Types.Mixed, default: {} }`
- **เก็บ option `_id` ไม่ใช่ label** → เปลี่ยนชื่อ option ภายหลังไม่ทำให้ค่าที่มีอยู่เพี้ยน

> ⚠️ **model-cache gotcha:** การเพิ่ม path ใหม่ (โดยเฉพาะ Mixed) เข้า Issue schema ต้อง
> restart dev server มิฉะนั้น mongoose ที่ cache schema เดิมไว้จะ drop ค่าเงียบ ๆ
> ต้อง restart หลังแก้ schema ก่อนทดสอบเขียนค่า

## 2. Validation (server, dynamic)

field def เป็นข้อมูล runtime ต่อโปรเจกต์ → zod นิยาม static ไม่ได้ จึงแยกเป็น 2 ชั้น
(แบบเดียวกับที่ hierarchy/assignee ตรวจใน service ตอนนี้):

1. **zod passthrough** — เพิ่ม `customFields: z.record(z.string(), z.unknown()).optional()`
   ใน `createIssueSchema` และ `updateIssueSchema`
2. **`validateCustomFields(project, values, { partial })`** (helper ใหม่) ตรวจจริง:
   - วนทุก def ของโปรเจกต์
   - **required:** บังคับตอน create เสมอ; ตอน update บังคับเฉพาะเมื่อฟิลด์นั้นถูกส่งมาแล้ว
     ตั้งเป็นค่าว่าง (partial update ที่ไม่ส่งฟิลด์มา = ข้าม)
   - **coercion/ตรวจชนิด:** text→string(trim, max 500), number→finite number,
     date→Date, checkbox→boolean, select→ต้องเป็น option._id จริงของฟิลด์นั้น,
     multiselect→array ของ option._id จริง (unique)
   - **strip** key ที่ไม่ตรงกับ def ใด ๆ ทิ้ง
   - คืน `Record<string, value>` ที่ normalize แล้วเพื่อเก็บลง issue
   - error ใช้ `errors.unprocessable(msg, "customFields.<id>")` ให้ฟอร์มโยง field ได้

- **ชนิดฟิลด์เปลี่ยนไม่ได้หลังสร้าง** — แก้ได้เฉพาะ name/required/options → ค่าที่เก็บไว้ไม่ขัดกัน

## 3. Surfaces

### 3.1 Settings — `CustomFieldsManager` (Manager+ เท่านั้น)

- section ใหม่ในหน้า `settings` แสดงรายการฟิลด์ (ชื่อ, badge ชนิด, required, จำนวน option, ลำดับ)
- เพิ่มฟิลด์: ชื่อ + ชนิด; ถ้า select/multiselect → จัดการ options (เพิ่ม/ลบ label)
- แก้ / ลบ (ลบเตือนว่าค่าที่กรอกไว้จะถูกซ่อน — ปล่อยค่า orphan ไว้ใน issue ได้ อ่านข้ามเมื่อ def หาย)
- จัดลำดับ (order) — up/down อย่างง่าย
- backend: `custom-field.service.ts` ใหม่ (`addCustomField`/`updateCustomField`/`deleteCustomField`,
  บังคับ role Manager+) + server actions ใน `projects/actions.ts`

### 3.2 New-issue form

- `NewIssueForm` รับ prop `customFields: FieldDef[]`
- render input ต่อชนิดใต้ฟิลด์เดิม; required-check ฝั่ง client mirror ฝั่ง server
- ส่งค่าไปพร้อม createIssue

### 3.3 Issue detail

- แสดงค่า custom field ในโซนฟิลด์; แก้ inline แบบเดียวกับ priority/assignee ผ่าน `updateIssue` (+version)
- log ต่อฟิลด์ที่เปลี่ยนจริงลง activity log โดยใช้ชื่อฟิลด์

### 3.4 `/search` filter

- **ชนิดที่กรองได้ = select / multiselect / checkbox** (ค่าเป็น discrete → เข้ากับ `FilterMenu`
  multi-select เดิมได้พอดี)
- `getSearchFilterOptions` → คืน def ที่กรองได้เพิ่ม (id, name, type, options)
- `advancedSearchIssues` → รับ `customFieldFilters: Record<fieldId, string[]>`,
  สร้าง query `customFields.<id>: { $in: ids }` (checkbox ค่าจับกับ boolean true/false)
  — AND ระหว่างฟิลด์, OR ภายในฟิลด์ (รวมกับ $or ของ q แบบ $and เหมือน assignee เดิม)
- URL encode เป็น `cf_<fieldId>=a,b`; `SearchClient` render `FilterMenu` ต่อฟิลด์ที่กรองได้
- **การกรอง text/number/date (range) เลื่อนไว้ก่อน** — คนละ UI และคุณค่าน้อยตอนนี้

## 4. Testing

- unit `validateCustomFields` — แต่ละชนิด, required, option ผิด, strip unknown
- service — add/update/delete field def (บังคับ role, ตรวจ option), createIssue/updateIssue เก็บ+ตรวจค่า
- search — query custom-field filter ถูกต้อง
- ตามแพตเทิร์นเทสต์เดิม (ปัจจุบัน 65 เขียว)

## 5. แผนการทำ (phased — แต่ละเฟสทดสอบได้)

1. model + `validateCustomFields` + zod passthrough + create/update service (ยังไม่มี UI)
2. Settings CRUD (`custom-field.service.ts` + `CustomFieldsManager` + actions)
3. New-issue form + issue detail inline edit
4. `/search` filter (service + SearchClient FilterMenu + URL)

## 6. Edge cases / ที่ยอมรับได้

- ลบ field def → ค่าใน issue orphan, อ่านข้าม (ไม่แสดง)
- ลบ option → ค่าที่อ้าง id นั้นแสดงเป็นว่าง/ไม่รู้จัก
- rename option → ปลอดภัย (id คงที่)
- เปลี่ยนชนิดหลังสร้าง → ไม่อนุญาต

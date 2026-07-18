# ระบบเชิญสมาชิก (Invitation) — Design

**วันที่:** 2026-07-18
**เป้าหมาย:** ให้ผู้ใช้สิทธิ์ Admin/Manager เชิญคนเข้าโปรเจกต์ด้วยอีเมล — คนที่มีบัญชี
แล้วเข้าทันที คนที่ยังไม่มีบัญชีจะถูกเชิญค้างไว้แล้ว claim อัตโนมัติเมื่อสมัคร/ล็อกอิน
ออกแบบให้รองรับทั้ง password และ OAuth (Google) ด้วย flow เดียว

## ขอบเขต

- เชิญด้วย **อีเมล** (auth-method-agnostic) — key ที่ email ไม่ใช่ userId
- **มีบัญชีแล้ว + ยังไม่ใช่สมาชิก** → เพิ่มเข้า `project.members` ทันที (status = accepted)
- **ยังไม่มีบัญชี** → สร้าง Invitation `pending` + คืนลิงก์ `/invite/<token>` ให้ก๊อปส่งเอง
- **claim ตอน sign-in:** ทุกครั้งที่ล็อกอินสำเร็จ (password หรือ Google) ระบบหา pending
  invitation ที่อีเมลตรง → เพิ่มเข้าโปรเจกต์ตามบทบาท → mark accepted
- **จัดการสมาชิก:** เปลี่ยนบทบาท, เอาออก, ดู/ยกเลิกคำเชิญที่ค้าง
- **แก้ช่องโหว่ org:** ผูก `defaultOrgId` ให้ครบทุกช่องทางล็อกอิน (รวม OAuth ที่ปัจจุบันหลุด)
- สิทธิ์เชิญ/จัดการสมาชิก = **Admin/Manager** (reuse action `member:assignRole` เดิม)

## ไม่รวมในงานนี้ (เพิ่มทีหลังได้ ไม่ต้องรื้อ)

ส่งอีเมลเชิญอัตโนมัติ (SMTP), เชิญระดับองค์กร (ตอนนี้ single-org auto-join),
groups/teams, domain allowlist, approval/request-access, seat/licensing

## ต่างจาก Jira ตรงไหน

เหมือน Jira: เชิญด้วยอีเมล, claim ตอน sign-in, token+หมดอายุ, บทบาทต่อโปรเจกต์,
รองรับ OAuth ต่าง: ยังไม่ส่งเมลอัตโนมัติ (ก๊อปลิงก์เอง) และเชิญ **ชั้นเดียว
(โปรเจกต์)** ขณะที่ Jira เชิญ 2 ชั้น (องค์กร → โปรเจกต์) — โมเดลเราเก็บ `orgId`
ไว้ด้วยจึงเติมชั้นองค์กรทีหลังได้

---

## A. Data model — `src/server/models/invitation.model.ts` (ใหม่)

คอลเลกชันใหม่ `Invitation` — 1 คำเชิญ = 1 อีเมล ต่อ 1 โปรเจกต์

```ts
export type InvitationStatus = "pending" | "accepted" | "revoked";

export interface IInvitation {
  _id: Types.ObjectId;
  email: string; // lowercase, trim — อีเมลผู้ถูกเชิญ
  projectId: Types.ObjectId; // ref Project
  orgId: Types.ObjectId; // ref Organization — เผื่อชั้นองค์กรในอนาคต
  role: ProjectRole; // "Admin" | "Manager" | "Member" | "Viewer"
  status: InvitationStatus; // default "pending"
  token: string; // crypto สุ่ม 32 bytes hex — unique, ใช้ทำลิงก์
  invitedBy: Types.ObjectId; // ref User — ใครเชิญ
  expiresAt: Date; // default now + 14 วัน
  acceptedBy?: Types.ObjectId; // ref User — ใคร claim (audit)
  acceptedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
```

Index:

```ts
// ค้นด้วย token ตอนเปิดลิงก์ /invite/[token]
invitationSchema.index({ token: 1 }, { unique: true });
// claim ตอน sign-in — หา pending ทั้งหมดของอีเมลนี้
invitationSchema.index({ email: 1, status: 1 });
// กันเชิญซ้ำ: 1 อีเมล pending ได้แค่ 1 ต่อโปรเจกต์
invitationSchema.index(
  { projectId: 1, email: 1 },
  { unique: true, partialFilterExpression: { status: "pending" } },
);
```

`ProjectRole` import จาก `rbac.ts` (มีอยู่แล้ว: Admin/Manager/Member/Viewer)

> **หมายเหตุ dev:** เพิ่ม schema path ใหม่ → ต้อง restart dev server ก่อนทดสอบ
> ไม่งั้น Mongoose model cache ทำให้เขียนฟิลด์ใหม่หลุดเงียบ ๆ

**ไม่แตะ** shape ของ `project.members` (ยังเป็น `{ userId, role }[]`) — แค่มี
service เพิ่ม/แก้/ลบเข้าไป

---

## B. แก้ช่องโหว่ผูกองค์กร — `ensureUserOrg(userId)`

**ปัญหาปัจจุบัน:** `getOrCreateDefaultOrg` + set `defaultOrgId` อยู่ใน
`registerUser` เท่านั้น (path password) ผู้ใช้ Google ที่ adapter สร้างผ่าน
MongoClient จะ**ไม่มี `defaultOrgId`** → `requireUserWithOrg()` โยน error
"บัญชีนี้ยังไม่ได้ผูกกับองค์กร"

**แก้:** แยกเป็นฟังก์ชัน idempotent ใน `auth.service.ts`

```ts
// ผูก user เข้าองค์กร default ถ้ายังไม่มี — เรียกซ้ำได้ปลอดภัย
export async function ensureUserOrg(userId: string): Promise<void> {
  await connectMongo();
  const user = await User.findById(userId);
  if (!user || user.defaultOrgId) return; // มีแล้ว → ไม่ทำอะไร
  const org = await getOrCreateDefaultOrg(user._id);
  user.defaultOrgId = org._id;
  await user.save();
}
```

เรียกจาก **2 จุด:**

| จุด                              | เมื่อไหร่                                  |
| -------------------------------- | ------------------------------------------ |
| `registerUser` (แทน inline เดิม) | สมัครด้วย password                         |
| NextAuth `events.createUser`     | OAuth adapter สร้าง user ครั้งแรก (Google) |

---

## C. Claim ตอน sign-in — `claimPendingInvitations(userId, email)`

ฟังก์ชันใน service ใหม่ `invitation.service.ts` เรียกจาก NextAuth
`events.signIn` (ยิงทุก provider ทุกครั้งที่ล็อกอินสำเร็จ)

```ts
// หา pending invitation ที่อีเมลตรง + ยังไม่หมดอายุ → เข้าโปรเจกต์ตามบทบาท
export async function claimPendingInvitations(
  userId: string,
  email: string,
): Promise<number> {
  await connectMongo();
  const now = new Date();
  const invites = await Invitation.find({
    email: email.toLowerCase(),
    status: "pending",
    expiresAt: { $gt: now },
  });
  let claimed = 0;
  for (const inv of invites) {
    const added = await addMemberIfAbsent(inv.projectId, userId, inv.role);
    inv.status = "accepted";
    inv.acceptedBy = new Types.ObjectId(userId);
    inv.acceptedAt = now;
    await inv.save();
    if (added) claimed++;
  }
  return claimed;
}
```

`addMemberIfAbsent(projectId, userId, role)` — helper ที่ `$addToSet` ไม่ได้
เพราะต้องเช็ก userId ซ้ำก่อน (members เป็น subdoc มี role) จึงโหลด project →
ถ้ายังไม่มี userId ใน members → push `{ userId, role }` → save คืน boolean

**ลำดับ event ตอน Google ล็อกอินครั้งแรก:** `createUser` (ผูก org) →
`signIn` (claim invites) — ทั้งคู่ทำงานครบ

**Wiring** ใน `auth.ts`:

```ts
events: {
  async createUser({ user }) {
    if (user.id) await ensureUserOrg(user.id);
  },
  async signIn({ user }) {
    if (user.id && user.email) {
      await claimPendingInvitations(user.id, user.email);
    }
  },
},
```

---

## D. Invitation service — logic หลัก (`invitation.service.ts`)

### D1. `inviteToProject({ projectKey, email, role, actorId })`

```
1. โหลด project + ตรวจ actor มี member:assignRole (Admin/Manager) → ไม่มี = 403
2. ถ้า role = "Admin" และ actor ไม่ใช่ Admin → 403 (ให้ Admin ได้เฉพาะ Admin)
3. normalize email → lowercase/trim
4. หา user ที่ email นี้:
   4a. มี user + เป็น member อยู่แล้ว → 409 "เป็นสมาชิกอยู่แล้ว"
   4b. มี user + ยังไม่ใช่ member → addMemberIfAbsent + สร้าง Invitation
       status=accepted (acceptedBy=user, acceptedAt=now) + แจ้งเตือนในแอป
       → คืน { status: "added", member: {...} }
   4c. ไม่มี user → upsert Invitation pending (token ใหม่, expiresAt +14d)
       ถ้ามี pending เดิมของอีเมล+โปรเจกต์นี้ → refresh role+token+expiresAt
       → คืน { status: "pending", inviteUrl: "<origin>/invite/<token>" }
```

### D2. `listProjectInvitations(projectKey, actorId)`

ตรวจสิทธิ์อ่าน (member ของโปรเจกต์) → คืน pending ที่ยังไม่หมดอายุ
`[{ id, email, role, invitedBy, expiresAt }]`

### D3. `revokeInvitation(invitationId, actorId)`

ตรวจ actor มี `member:assignRole` ในโปรเจกต์ของ invite → set status="revoked"

### D4. `acceptInvitation(token, userId, userEmail)`

ใช้ตอนกดปุ่มในหน้า `/invite/[token]` (logged-in & อีเมลตรง)

```
1. หา invitation ด้วย token → ไม่เจอ/revoked = 404, หมดอายุ = 410
2. เทียบ invitation.email === userEmail (case-insensitive) → ไม่ตรง = 403
   "คำเชิญนี้สำหรับอีเมลอื่น"
3. addMemberIfAbsent + mark accepted → คืน { projectKey }
```

### D5. member management (ไฟล์เดียวกันหรือ `project.service.ts`)

```
updateProjectMemberRole({ projectKey, targetUserId, role, actorId })
  - actor ต้องมี member:assignRole
  - ให้ role "Admin" ได้เฉพาะ actor ที่เป็น Admin
  - ถ้าลด Admin คนสุดท้ายลงเป็น non-Admin → 409 "ต้องมี Admin อย่างน้อย 1 คน"

removeProjectMember({ projectKey, targetUserId, actorId })
  - actor ต้องมี member:assignRole
  - ถ้า target เป็น Admin คนสุดท้าย → 409 (guard เดียวกัน)
  - ตัดออกจาก members
```

**Pure helpers (เทสต์ง่ายแบบ rbac.test.ts):**

```ts
// นับ Admin แล้วบอกว่าการเปลี่ยนนี้จะเหลือ Admin 0 คนไหม
isLastAdminChange(members, targetUserId, newRoleOrRemove): boolean
// actor ให้บทบาทนี้ได้ไหม (Admin เท่านั้นที่ให้ Admin ได้)
canGrantRole(actorRole, targetRole): boolean
// invitation หมดอายุ/ใช้ได้ไหม
isInvitationClaimable(status, expiresAt, now): boolean
```

---

## E. API routes

ตามแพตเทิร์นเดิม (`withErrorHandling` + `requireUser` + `jsonOk`)

| Method + Path                                 | ทำอะไร                       | คืน                                |
| --------------------------------------------- | ---------------------------- | ---------------------------------- |
| `POST /api/projects/[key]/invitations`        | เชิญ `{ email, role }`       | `{ status, inviteUrl? , member? }` |
| `GET /api/projects/[key]/invitations`         | list pending                 | `{ invitations: [...] }`           |
| `DELETE /api/invitations/[id]`                | ยกเลิก (revoke)              | `{ ok: true }`                     |
| `POST /api/invitations/[token]/accept`        | ยอมรับ (logged-in, อีเมลตรง) | `{ projectKey }`                   |
| `PATCH /api/projects/[key]/members/[userId]`  | เปลี่ยนบทบาท `{ role }`      | `{ member }`                       |
| `DELETE /api/projects/[key]/members/[userId]` | เอาสมาชิกออก                 | `{ ok: true }`                     |

**HTTP error mapping** (ผ่าน AppError เดิม): 403 สิทธิ์ไม่พอ, 409 สมาชิกซ้ำ/
Admin คนสุดท้าย, 404 ไม่พบ invite, 410 หมดอายุ

---

## F. UI

### F1. หน้า Settings โปรเจกต์ — ต่อยอด section สมาชิกเดิม

`src/app/(app)/projects/[projectKey]/settings/page.tsx`

ตอนนี้เขียนว่า "จะเพิ่มในเฟสถัดไป" — แทนที่ด้วย (แสดงเมื่อ `canEdit` =
Manager+):

- ปุ่ม **"เพิ่มสมาชิก"** → modal สไตล์ Add people (ช่องอีเมล + dropdown บทบาท)
  - ผลลัพธ์ added → toast "เพิ่ม X เข้าโปรเจกต์แล้ว"
  - ผลลัพธ์ pending → แสดงลิงก์ + ปุ่มคัดลอก "ยังไม่มีบัญชี — ส่งลิงก์นี้ให้เขา"
- แถวสมาชิก: dropdown เปลี่ยนบทบาท + ปุ่มเอาออก
  - ปุ่มเอาออก/ลดขั้น **disable เมื่อเป็น Admin คนสุดท้าย** (client เช็กจากลิสต์)
- section **"คำเชิญที่รออยู่"**: อีเมล + บทบาท + ปุ่มคัดลอกลิงก์ + ปุ่มยกเลิก

ใช้ **in-app dialog สไตล์เดิม ไม่ใช่ `window.confirm`** (freeze preview) ภาษาไทย

### F2. หน้ารับคำเชิญ — `src/app/invite/[token]/page.tsx` (ใหม่)

server component โหลด invitation ด้วย token → แยกตามสถานะผู้ใช้/คำเชิญ:

| สถานะผู้ใช้           | แสดง                                                                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| ยังไม่ล็อกอิน         | การ์ด "คุณถูกเชิญเข้า **<โปรเจกต์>** บทบาท **<role>**" + ปุ่ม เข้าสู่ระบบ/สมัคร (prefill อีเมล) → auth เสร็จ claim อัตโนมัติ → เด้งเข้าโปรเจกต์ |
| ล็อกอิน & อีเมลตรง    | ปุ่ม **"เข้าร่วมโปรเจกต์"** → เรียก accept → เด้งเข้าบอร์ด                                                                                      |
| ล็อกอิน & อีเมลไม่ตรง | "คำเชิญนี้สำหรับ **<email>** คุณล็อกอินเป็น **<email ปัจจุบัน>**"                                                                               |
| หมดอายุ/revoked       | "คำเชิญนี้ใช้ไม่ได้แล้ว"                                                                                                                        |

หน้านี้อยู่นอก `(app)` group เพราะต้องเข้าได้ตอนยังไม่ล็อกอิน

---

## G. Testing (Vitest — เน้น pure logic แบบ `rbac.test.ts`)

`tests/unit/invitation.test.ts`:

| เทสต์                   | ตรวจ                                                       |
| ----------------------- | ---------------------------------------------------------- |
| `canGrantRole`          | Admin ให้ทุกบทบาทได้ / Manager ให้ Admin ไม่ได้            |
| `isLastAdminChange`     | ลด/ลบ Admin คนสุดท้าย = true, มี Admin อื่น = false        |
| `isInvitationClaimable` | pending+ยังไม่หมด = true, expired/revoked/accepted = false |
| token generator         | สุ่ม, ยาวคงที่, ไม่ซ้ำใน N ครั้ง                           |

`tests/unit/invitation-resolve.test.ts` (ถ้าแยก resolve เป็น pure ได้):
existing-member → conflict, existing-nonmember → add, no-account → pending

DB-touching (`addMemberIfAbsent`, `claimPendingInvitations`, `ensureUserOrg`)
เป็น wrapper บาง ๆ — ครอบด้วย e2e/integration ถ้ามี, unit เน้น decision function

---

## H. สรุปไฟล์ที่แตะ

**สร้างใหม่:**

- `src/server/models/invitation.model.ts`
- `src/server/services/invitation.service.ts`
- `src/app/api/projects/[key]/invitations/route.ts` (POST/GET)
- `src/app/api/invitations/[id]/route.ts` (DELETE)
- `src/app/api/invitations/[token]/accept/route.ts` (POST)
- `src/app/api/projects/[key]/members/[userId]/route.ts` (PATCH/DELETE)
- `src/app/invite/[token]/page.tsx` + client component
- `tests/unit/invitation.test.ts`

**แก้ของเดิม:**

- `src/server/services/auth.service.ts` — แยก `ensureUserOrg`, ให้ `registerUser` เรียก
- `src/server/auth/auth.ts` — เพิ่ม `events.createUser` + `events.signIn`
- `src/server/validation/` — schema ใหม่ `inviteSchema { email, role }`
- `src/app/(app)/projects/[projectKey]/settings/page.tsx` + component สมาชิก

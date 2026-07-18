# ระบบเชิญสมาชิก (Invitation) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ให้ Admin/Manager เชิญคนเข้าโปรเจกต์ด้วยอีเมล — มีบัญชีเข้าทันที ไม่มีบัญชี claim ตอน sign-in — พร้อมแก้ช่องโหว่ผูกองค์กรให้ครบทุกช่องทางล็อกอิน (รวม OAuth)

**Architecture:** เพิ่มคอลเลกชัน `Invitation` (key ด้วยอีเมล) + service layer แยกตรรกะ pure ออกมาเป็น `invitation-logic.ts` (เทสต์ด้วย Vitest) การกลายเป็นสมาชิกทำผ่าน `addMemberIfAbsent` (atomic `$push` เมื่อยังไม่มี) claim ผูกกับ NextAuth `events.signIn`, ผูก org ผูกกับ `events.createUser` + `registerUser` ผ่าน `ensureUserOrg` UI ขับด้วย **server actions** (ตามแบบ `CustomFieldsManager`/`settings/actions.ts` เดิม) ไม่ใช่ REST route

**Tech Stack:** Next.js 16 App Router, React 19, next-auth v5 (beta), Mongoose v9, Zod v4, Vitest v4, Tailwind v4

## Global Constraints

- ทุก service ที่แตะ DB เรียก `await connectDB()` ก่อน query (import จาก `@/server/db/connect`)
- โยน error ผ่าน `errors.*` จาก `@/server/errors/AppError` เท่านั้น — ห้ามโยน string/Error ดิบ (ไม่มีโค้ด `GONE`/410 → คำเชิญหมดอายุใช้ `errors.unprocessable` = 422)
- role ใช้ `ProjectRole` + `PROJECT_ROLES` จาก `@/server/auth/rbac` เท่านั้น (Admin/Manager/Member/Viewer)
- สิทธิ์เชิญ/จัดการสมาชิก = action `member:assignRole` (Admin/Manager) ผ่าน `requirePermission`
- ให้บทบาท **Admin** ได้เฉพาะ actor ที่เป็น Admin
- ห้ามลบ/ลดขั้น **Admin คนสุดท้าย** → `errors.conflict("ต้องมี Admin อย่างน้อย 1 คน")`
- อีเมล normalize เป็น lowercase+trim ก่อนเทียบ/บันทึกเสมอ
- อายุคำเชิญ = **14 วัน** (`INVITE_TTL_DAYS = 14`)
- ข้อความ/label ทั้งหมดเป็นภาษาไทย, ปุ่ม/ฟอร์มตามคลาส Tailwind ที่มีอยู่ (`bg-accent`, `border-border`, `text-muted` ฯลฯ)
- UI ยืนยันการลบ/ยกเลิก **ใช้ dialog ในแอป (`components/ui/Modal`) ไม่ใช่ `window.confirm`**
- **เพิ่ม schema path ใหม่ (Invitation) → ต้อง restart dev server ก่อนทดสอบ** ไม่งั้น Mongoose model cache ทำให้เขียนหลุดเงียบ ๆ
- commit ภาษาไทย conventional, บรรทัด body ≤100 ตัวอักษร, ปิดท้าย `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`

## หมายเหตุการเบี่ยงจากสเปก (ตั้งใจ)

1. **ไม่สร้าง REST API routes** ตามสเปกหัวข้อ E — settings UI เดิมขับด้วย server actions (`settings/actions.ts`) ทุก mutation จึงทำเป็น server action เพื่อความสม่ำเสมอ ไม่มี client ภายนอกที่ต้องใช้ REST
2. **ตัดการแจ้งเตือนในแอปตอนถูกเพิ่มเข้าโปรเจกต์** (สเปก D1-4b) — โมเดล `Notification` เดิมบังคับ `issueId` (ผูกกับ issue) invite ไม่มี issue จึงไม่พอดี เลื่อนออก (เป็น optional อยู่แล้ว)

---

### Task 1: Pure logic module + tests (`invitation-logic.ts`)

**Files:**

- Create: `src/server/services/invitation-logic.ts`
- Test: `tests/unit/invitation-logic.test.ts`

**Interfaces:**

- Produces:
  - `INVITE_TTL_DAYS: number` (= 14)
  - `normalizeEmail(email: string): string`
  - `generateInviteToken(): string` (hex 64 ตัว)
  - `expiryFromNow(days: number, now?: Date): Date`
  - `isInvitationClaimable(status: string, expiresAt: Date, now: Date): boolean`
  - `canGrantRole(actorRole: ProjectRole, targetRole: ProjectRole): boolean`
  - `isLastAdmin(members: readonly Membership[], targetUserId: string): boolean`

- [ ] **Step 1: เขียนเทสต์ที่ยังไม่ผ่าน**

`tests/unit/invitation-logic.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import {
  INVITE_TTL_DAYS,
  normalizeEmail,
  generateInviteToken,
  expiryFromNow,
  isInvitationClaimable,
  canGrantRole,
  isLastAdmin,
} from "@/server/services/invitation-logic";
import type { Membership } from "@/server/auth/rbac";

describe("normalizeEmail", () => {
  it("lowercase + trim", () => {
    expect(normalizeEmail("  Foo@Bar.COM ")).toBe("foo@bar.com");
  });
});

describe("generateInviteToken", () => {
  it("hex 64 ตัว และไม่ซ้ำกัน", () => {
    const a = generateInviteToken();
    const b = generateInviteToken();
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(b);
  });
});

describe("expiryFromNow", () => {
  it("บวกวันตามจำนวนที่ให้", () => {
    const now = new Date("2026-07-18T00:00:00.000Z");
    expect(expiryFromNow(14, now).toISOString()).toBe(
      "2026-08-01T00:00:00.000Z",
    );
  });
});

describe("isInvitationClaimable", () => {
  const now = new Date("2026-07-18T00:00:00.000Z");
  const future = new Date("2026-07-20T00:00:00.000Z");
  const past = new Date("2026-07-01T00:00:00.000Z");
  it("pending + ยังไม่หมดอายุ = true", () => {
    expect(isInvitationClaimable("pending", future, now)).toBe(true);
  });
  it("pending + หมดอายุ = false", () => {
    expect(isInvitationClaimable("pending", past, now)).toBe(false);
  });
  it("accepted/revoked = false", () => {
    expect(isInvitationClaimable("accepted", future, now)).toBe(false);
    expect(isInvitationClaimable("revoked", future, now)).toBe(false);
  });
});

describe("canGrantRole", () => {
  it("Admin ให้ได้ทุกบทบาท", () => {
    expect(canGrantRole("Admin", "Admin")).toBe(true);
    expect(canGrantRole("Admin", "Viewer")).toBe(true);
  });
  it("Manager ให้ Admin ไม่ได้ แต่บทบาทอื่นได้", () => {
    expect(canGrantRole("Manager", "Admin")).toBe(false);
    expect(canGrantRole("Manager", "Member")).toBe(true);
  });
});

describe("isLastAdmin", () => {
  const members: Membership[] = [
    { userId: "a", role: "Admin" },
    { userId: "b", role: "Member" },
  ];
  it("Admin คนเดียว = true", () => {
    expect(isLastAdmin(members, "a")).toBe(true);
  });
  it("ไม่ใช่ Admin = false", () => {
    expect(isLastAdmin(members, "b")).toBe(false);
  });
  it("มี Admin หลายคน = false", () => {
    const two: Membership[] = [
      { userId: "a", role: "Admin" },
      { userId: "c", role: "Admin" },
    ];
    expect(isLastAdmin(two, "a")).toBe(false);
  });
  it("ไม่พบ userId = false", () => {
    expect(isLastAdmin(members, "ghost")).toBe(false);
  });
});
```

- [ ] **Step 2: รันเทสต์ให้เห็นว่า fail**

Run: `npm test -- invitation-logic`
Expected: FAIL — module ยังไม่มี (`Cannot find module .../invitation-logic`)

- [ ] **Step 3: เขียน implementation ให้ผ่าน**

`src/server/services/invitation-logic.ts`:

```ts
import { randomBytes } from "node:crypto";

import { type ProjectRole, type Membership } from "@/server/auth/rbac";

/** อายุคำเชิญเริ่มต้น (วัน) */
export const INVITE_TTL_DAYS = 14;

/** normalize อีเมลก่อนเทียบ/บันทึก */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** token สุ่มเดาไม่ได้สำหรับลิงก์ /invite/<token> */
export function generateInviteToken(): string {
  return randomBytes(32).toString("hex");
}

/** วันหมดอายุ = now + days */
export function expiryFromNow(days: number, now: Date = new Date()): Date {
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
}

/** คำเชิญยัง claim ได้ไหม (pending + ยังไม่หมดอายุ) */
export function isInvitationClaimable(
  status: string,
  expiresAt: Date,
  now: Date,
): boolean {
  return status === "pending" && expiresAt.getTime() > now.getTime();
}

/** actor ให้บทบาทนี้ได้ไหม — ให้ Admin ได้เฉพาะ Admin */
export function canGrantRole(
  actorRole: ProjectRole,
  targetRole: ProjectRole,
): boolean {
  if (targetRole === "Admin") return actorRole === "Admin";
  return true;
}

/** target เป็น Admin คนสุดท้ายของโปรเจกต์ไหม (กันลบ/ลดขั้น) */
export function isLastAdmin(
  members: readonly Membership[],
  targetUserId: string,
): boolean {
  const target = members.find((m) => m.userId === targetUserId);
  if (!target || target.role !== "Admin") return false;
  return members.filter((m) => m.role === "Admin").length === 1;
}
```

- [ ] **Step 4: รันเทสต์ให้ผ่าน**

Run: `npm test -- invitation-logic`
Expected: PASS ทุกเคส

- [ ] **Step 5: Commit**

```bash
git add src/server/services/invitation-logic.ts tests/unit/invitation-logic.test.ts
git commit -m "feat(invite): ตรรกะ pure ของคำเชิญ (token/หมดอายุ/สิทธิ์ให้บทบาท/last-admin)"
```

---

### Task 2: Invitation model + export

**Files:**

- Create: `src/server/models/invitation.model.ts`
- Modify: `src/server/models/index.ts` (เพิ่ม export)

**Interfaces:**

- Consumes: `PROJECT_ROLES`, `ProjectRole` จาก rbac
- Produces: `Invitation` (Mongoose Model), `IInvitation`, `INVITATION_STATUSES`, `InvitationStatus`

- [ ] **Step 1: เขียน model**

`src/server/models/invitation.model.ts`:

```ts
import mongoose, { Schema, type Model, type Types } from "mongoose";

import { PROJECT_ROLES, type ProjectRole } from "@/server/auth/rbac";

/**
 * คำเชิญเข้าโปรเจกต์ — key ด้วยอีเมล (auth-method-agnostic).
 * มีบัญชีแล้ว → status=accepted ทันที; ยังไม่มี → pending, claim ตอน sign-in.
 * เก็บ orgId เผื่อขยายชั้นองค์กรภายหลังโดยไม่ต้องรื้อ.
 */
export const INVITATION_STATUSES = ["pending", "accepted", "revoked"] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

export interface IInvitation {
  _id: Types.ObjectId;
  email: string;
  projectId: Types.ObjectId;
  orgId: Types.ObjectId;
  role: ProjectRole;
  status: InvitationStatus;
  token: string;
  invitedBy: Types.ObjectId;
  expiresAt: Date;
  acceptedBy?: Types.ObjectId;
  acceptedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const invitationSchema = new Schema<IInvitation>(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    orgId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    role: { type: String, enum: PROJECT_ROLES, required: true },
    status: {
      type: String,
      enum: INVITATION_STATUSES,
      required: true,
      default: "pending",
    },
    token: { type: String, required: true, unique: true },
    invitedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    expiresAt: { type: Date, required: true },
    acceptedBy: { type: Schema.Types.ObjectId, ref: "User" },
    acceptedAt: { type: Date },
  },
  { timestamps: true },
);

// claim ตอน sign-in — หา pending ทั้งหมดของอีเมลนี้
invitationSchema.index({ email: 1, status: 1 });
// กันเชิญซ้ำ: 1 อีเมล pending ได้แค่ 1 ต่อโปรเจกต์
invitationSchema.index(
  { projectId: 1, email: 1 },
  { unique: true, partialFilterExpression: { status: "pending" } },
);

export const Invitation: Model<IInvitation> =
  (mongoose.models.Invitation as Model<IInvitation>) ??
  mongoose.model<IInvitation>("Invitation", invitationSchema);
```

- [ ] **Step 2: เพิ่ม export ใน index**

`src/server/models/index.ts` — เพิ่มบรรทัดต่อท้าย (หลัง SavedFilter export):

```ts
export {
  Invitation,
  INVITATION_STATUSES,
  type IInvitation,
  type InvitationStatus,
} from "./invitation.model";
```

- [ ] **Step 3: typecheck**

Run: `npm run typecheck`
Expected: ผ่าน ไม่มี error

- [ ] **Step 4: Commit**

```bash
git add src/server/models/invitation.model.ts src/server/models/index.ts
git commit -m "feat(invite): เพิ่มโมเดล Invitation (email-keyed) + index กันเชิญซ้ำ"
```

---

### Task 3: Validation schema

**Files:**

- Create: `src/server/validation/invitation.schema.ts`

**Interfaces:**

- Produces: `inviteSchema` (`{ email, role }`), `projectRoleSchema` (`z.enum(PROJECT_ROLES)`), `InviteInput`

- [ ] **Step 1: เขียน schema**

`src/server/validation/invitation.schema.ts`:

```ts
import { z } from "zod";

import { PROJECT_ROLES } from "@/server/auth/rbac";

/** บทบาทในโปรเจกต์ (ใช้ทั้งตอนเชิญและตอนเปลี่ยนบทบาท) */
export const projectRoleSchema = z.enum(PROJECT_ROLES);

/** ข้อมูลตอนเชิญสมาชิกเข้าโปรเจกต์ */
export const inviteSchema = z.object({
  email: z.email("อีเมลไม่ถูกต้อง"),
  role: projectRoleSchema,
});

export type InviteInput = z.infer<typeof inviteSchema>;
```

- [ ] **Step 2: typecheck**

Run: `npm run typecheck`
Expected: ผ่าน (ยืนยัน `z.enum(PROJECT_ROLES)` รับ readonly tuple ได้ใน zod v4)

- [ ] **Step 3: Commit**

```bash
git add src/server/validation/invitation.schema.ts
git commit -m "feat(invite): schema ตรวจอีเมล+บทบาทตอนเชิญ"
```

---

### Task 4: แก้ช่องโหว่ผูกองค์กร — `ensureUserOrg`

**Files:**

- Modify: `src/server/services/auth.service.ts`

**Interfaces:**

- Produces: `ensureUserOrg(userId: string): Promise<void>` (idempotent)
- `registerUser` เปลี่ยนภายในให้เรียก `ensureUserOrg` แทน inline (signature เดิมไม่เปลี่ยน)

- [ ] **Step 1: เพิ่ม `ensureUserOrg` + ให้ `registerUser` เรียกใช้**

แก้ `src/server/services/auth.service.ts`:

เพิ่มฟังก์ชันใหม่ (วางหลัง `getOrCreateDefaultOrg`):

```ts
/**
 * ผูก user เข้าองค์กร default ถ้ายังไม่มี — idempotent, เรียกซ้ำปลอดภัย.
 * เรียกจาก registerUser (password) และ NextAuth events.createUser (OAuth)
 * เพื่อให้ทุกช่องทางล็อกอินได้ defaultOrgId เหมือนกัน.
 */
export async function ensureUserOrg(userId: string): Promise<void> {
  await connectDB();
  const user = await User.findById(userId);
  if (!user || user.defaultOrgId) return;
  const org = await getOrCreateDefaultOrg(user._id);
  user.defaultOrgId = org._id;
  await user.save();
}
```

แทนบล็อกท้าย `registerUser` เดิม:

```ts
  const org = await getOrCreateDefaultOrg(user._id);
  user.defaultOrgId = org._id;
  await user.save();

  return {
```

ด้วย:

```ts
  await ensureUserOrg(user._id.toString());

  return {
```

- [ ] **Step 2: typecheck + เทสต์เดิมไม่พัง**

Run: `npm run typecheck && npm test`
Expected: ผ่านทั้งคู่ (ไม่มีเทสต์เดิมที่อ้าง register)

- [ ] **Step 3: Commit**

```bash
git add src/server/services/auth.service.ts
git commit -m "refactor(auth): แยก ensureUserOrg ให้ผูก org ซ้ำได้ (เตรียมใช้กับ OAuth)"
```

---

### Task 5: `addMemberIfAbsent` + จัดการสมาชิกใน `project.service.ts`

**Files:**

- Modify: `src/server/services/project.service.ts`

**Interfaces:**

- Consumes: `canGrantRole`, `isLastAdmin` (Task 1); `projectRoleSchema` (Task 3)
- Produces:
  - `addMemberIfAbsent(projectId: Types.ObjectId, userId: string, role: ProjectRole): Promise<boolean>`
  - `updateProjectMemberRole(projectKey: string, targetUserId: string, role: unknown, actorId: string): Promise<void>`
  - `removeProjectMember(projectKey: string, targetUserId: string, actorId: string): Promise<void>`

- [ ] **Step 1: เพิ่ม import**

หัวไฟล์ `src/server/services/project.service.ts` — ขยาย import ที่มีอยู่:

```ts
import {
  requirePermission,
  requireProjectPermission,
  getProjectRole,
  type ProjectRole,
  type Membership,
} from "@/server/auth/rbac";
import { canGrantRole, isLastAdmin } from "./invitation-logic";
import { projectRoleSchema } from "@/server/validation/invitation.schema";
import { errors } from "@/server/errors/AppError";
```

(หมายเหตุ: `errors`, `getProjectRole`, `requirePermission` import อยู่แล้วบางส่วน — รวมให้ไม่ซ้ำ)

- [ ] **Step 2: เพิ่ม 3 ฟังก์ชันท้ายไฟล์**

```ts
/** helper: ใส่ user เข้า members แบบ atomic เฉพาะเมื่อยังไม่มี — คืน true ถ้าเพิ่งเพิ่ม */
export async function addMemberIfAbsent(
  projectId: Types.ObjectId,
  userId: string,
  role: ProjectRole,
): Promise<boolean> {
  await connectDB();
  const res = await Project.updateOne(
    { _id: projectId, "members.userId": { $ne: new Types.ObjectId(userId) } },
    { $push: { members: { userId: new Types.ObjectId(userId), role } } },
  );
  return res.modifiedCount > 0;
}

/** helper: members ในรูปแบบ Membership[] (string id) สำหรับ rbac/logic */
function toMemberships(project: IProject): Membership[] {
  return project.members.map((m) => ({
    userId: m.userId.toString(),
    role: m.role,
  }));
}

/** เปลี่ยนบทบาทสมาชิก — Admin/Manager, ให้ Admin ได้เฉพาะ Admin, กัน Admin คนสุดท้าย */
export async function updateProjectMemberRole(
  projectKey: string,
  targetUserId: string,
  role: unknown,
  actorId: string,
): Promise<void> {
  const newRole = projectRoleSchema.parse(role);
  const { project, role: actorRole } = await getProjectForUser(
    projectKey,
    actorId,
  );
  requirePermission(actorRole, "member:assignRole");
  if (!canGrantRole(actorRole, newRole)) {
    throw errors.forbidden("เฉพาะ Admin เท่านั้นที่กำหนดบทบาท Admin ได้");
  }

  const members = toMemberships(project);
  if (getProjectRole(members, targetUserId) === null) {
    throw errors.notFound("ไม่พบสมาชิกนี้ในโปรเจกต์");
  }
  if (newRole !== "Admin" && isLastAdmin(members, targetUserId)) {
    throw errors.conflict("ต้องมี Admin อย่างน้อย 1 คน");
  }

  await connectDB();
  await Project.updateOne(
    { _id: project._id, "members.userId": new Types.ObjectId(targetUserId) },
    { $set: { "members.$.role": newRole } },
  );
}

/** เอาสมาชิกออก — Admin/Manager, กัน Admin คนสุดท้าย */
export async function removeProjectMember(
  projectKey: string,
  targetUserId: string,
  actorId: string,
): Promise<void> {
  const { project, role: actorRole } = await getProjectForUser(
    projectKey,
    actorId,
  );
  requirePermission(actorRole, "member:assignRole");

  const members = toMemberships(project);
  if (getProjectRole(members, targetUserId) === null) {
    throw errors.notFound("ไม่พบสมาชิกนี้ในโปรเจกต์");
  }
  if (isLastAdmin(members, targetUserId)) {
    throw errors.conflict("ต้องมี Admin อย่างน้อย 1 คน");
  }

  await connectDB();
  await Project.updateOne(
    { _id: project._id },
    { $pull: { members: { userId: new Types.ObjectId(targetUserId) } } },
  );
}
```

- [ ] **Step 3: typecheck**

Run: `npm run typecheck`
Expected: ผ่าน

- [ ] **Step 4: Commit**

```bash
git add src/server/services/project.service.ts
git commit -m "feat(invite): เพิ่ม addMemberIfAbsent + เปลี่ยนบทบาท/เอาสมาชิกออก (กัน Admin คนสุดท้าย)"
```

---

### Task 6: Invitation service

**Files:**

- Create: `src/server/services/invitation.service.ts`

**Interfaces:**

- Consumes: `addMemberIfAbsent` (Task 5); `Invitation`/`IInvitation` (Task 2); `inviteSchema` (Task 3); pure helpers (Task 1)
- Produces:
  - `inviteToProject(projectKey, input, actorId): Promise<InviteResult>`
  - `listProjectInvitations(projectKey, actorId): Promise<InvitationView[]>`
  - `revokeInvitation(invitationId, actorId): Promise<void>`
  - `acceptInvitation(token, userId, userEmail): Promise<{ projectKey: string }>`
  - `getInvitationLanding(token): Promise<InvitationLanding | null>`
  - `claimPendingInvitations(userId, email): Promise<number>`
  - types: `InviteResult`, `InvitationView`, `InvitationLanding`

- [ ] **Step 1: เขียน service**

`src/server/services/invitation.service.ts`:

```ts
import { Types } from "mongoose";

import { connectDB } from "@/server/db/connect";
import { Invitation, Project, User, type IInvitation } from "@/server/models";
import { errors } from "@/server/errors/AppError";
import { requirePermission, type ProjectRole } from "@/server/auth/rbac";
import { inviteSchema } from "@/server/validation/invitation.schema";
import {
  INVITE_TTL_DAYS,
  normalizeEmail,
  generateInviteToken,
  expiryFromNow,
  isInvitationClaimable,
  canGrantRole,
} from "./invitation-logic";
import { getProjectForUser, addMemberIfAbsent } from "./project.service";

export type InviteResult =
  | { status: "added"; userId: string; name: string; role: ProjectRole }
  | { status: "pending"; token: string; email: string; role: ProjectRole };

export interface InvitationView {
  id: string;
  email: string;
  role: ProjectRole;
  token: string;
}

export interface InvitationLanding {
  email: string;
  role: ProjectRole;
  projectKey: string;
  projectName: string;
  state: "valid" | "expired" | "invalid";
}

/** เชิญคนเข้าโปรเจกต์ด้วยอีเมล (Admin/Manager) */
export async function inviteToProject(
  projectKey: string,
  input: unknown,
  actorId: string,
): Promise<InviteResult> {
  const { email, role } = inviteSchema.parse(input);
  const normEmail = normalizeEmail(email);

  const { project, role: actorRole } = await getProjectForUser(
    projectKey,
    actorId,
  );
  requirePermission(actorRole, "member:assignRole");
  if (!canGrantRole(actorRole, role)) {
    throw errors.forbidden("เฉพาะ Admin เท่านั้นที่กำหนดบทบาท Admin ได้");
  }

  await connectDB();
  const user = await User.findOne({ email: normEmail })
    .select("_id name")
    .lean<{ _id: Types.ObjectId; name?: string }>();

  if (user) {
    const already = project.members.some(
      (m) => m.userId.toString() === user._id.toString(),
    );
    if (already) throw errors.conflict("ผู้ใช้นี้เป็นสมาชิกอยู่แล้ว");

    await addMemberIfAbsent(project._id, user._id.toString(), role);
    await Invitation.create({
      email: normEmail,
      projectId: project._id,
      orgId: project.orgId,
      role,
      status: "accepted",
      token: generateInviteToken(),
      invitedBy: new Types.ObjectId(actorId),
      expiresAt: expiryFromNow(INVITE_TTL_DAYS),
      acceptedBy: user._id,
      acceptedAt: new Date(),
    });
    return {
      status: "added",
      userId: user._id.toString(),
      name: user.name ?? normEmail,
      role,
    };
  }

  // ยังไม่มีบัญชี → upsert pending (refresh role/token/expiry ถ้ามี pending เดิม)
  const token = generateInviteToken();
  await Invitation.findOneAndUpdate(
    { projectId: project._id, email: normEmail, status: "pending" },
    {
      $set: {
        role,
        token,
        expiresAt: expiryFromNow(INVITE_TTL_DAYS),
        invitedBy: new Types.ObjectId(actorId),
        orgId: project.orgId,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return { status: "pending", token, email: normEmail, role };
}

/** คำเชิญที่ค้าง (pending, ยังไม่หมดอายุ) — สำหรับหน้า settings (Admin/Manager) */
export async function listProjectInvitations(
  projectKey: string,
  actorId: string,
): Promise<InvitationView[]> {
  const { project, role } = await getProjectForUser(projectKey, actorId);
  requirePermission(role, "member:assignRole");

  await connectDB();
  const invites = await Invitation.find({
    projectId: project._id,
    status: "pending",
    expiresAt: { $gt: new Date() },
  })
    .sort({ updatedAt: -1 })
    .lean<IInvitation[]>();

  return invites.map((inv) => ({
    id: inv._id.toString(),
    email: inv.email,
    role: inv.role,
    token: inv.token,
  }));
}

/** ยกเลิกคำเชิญที่ค้าง (Admin/Manager ของโปรเจกต์ที่คำเชิญนั้นอยู่) */
export async function revokeInvitation(
  invitationId: string,
  actorId: string,
): Promise<void> {
  await connectDB();
  const inv = await Invitation.findById(invitationId);
  if (!inv || inv.status !== "pending") {
    throw errors.notFound("ไม่พบคำเชิญนี้");
  }
  const project = await Project.findById(inv.projectId)
    .select("key")
    .lean<{ key: string }>();
  if (!project) throw errors.notFound("ไม่พบโปรเจกต์");

  // ตรวจสิทธิ์ผ่าน getProjectForUser (โยน 403 ถ้าไม่ใช่สมาชิก)
  const { role } = await getProjectForUser(project.key, actorId);
  requirePermission(role, "member:assignRole");

  inv.status = "revoked";
  await inv.save();
}

/** ยอมรับคำเชิญจากหน้า /invite/[token] (ต้องล็อกอิน + อีเมลตรง) */
export async function acceptInvitation(
  token: string,
  userId: string,
  userEmail: string,
): Promise<{ projectKey: string }> {
  await connectDB();
  const inv = await Invitation.findOne({ token });
  if (!inv || inv.status === "revoked") {
    throw errors.notFound("ไม่พบคำเชิญนี้");
  }
  if (
    inv.status === "pending" &&
    !isInvitationClaimable(inv.status, inv.expiresAt, new Date())
  ) {
    throw errors.unprocessable("คำเชิญนี้หมดอายุแล้ว");
  }
  if (normalizeEmail(userEmail) !== inv.email) {
    throw errors.forbidden("คำเชิญนี้สำหรับอีเมลอื่น");
  }

  await addMemberIfAbsent(inv.projectId, userId, inv.role);
  inv.status = "accepted";
  inv.acceptedBy = new Types.ObjectId(userId);
  inv.acceptedAt = new Date();
  await inv.save();

  const project = await Project.findById(inv.projectId)
    .select("key")
    .lean<{ key: string }>();
  if (!project) throw errors.notFound("ไม่พบโปรเจกต์");
  return { projectKey: project.key };
}

/** ข้อมูลไว้ render หน้า /invite/[token] (ไม่ต้องล็อกอินก็อ่านได้) */
export async function getInvitationLanding(
  token: string,
): Promise<InvitationLanding | null> {
  await connectDB();
  const inv = await Invitation.findOne({ token }).lean<IInvitation>();
  if (!inv) return null;

  const project = await Project.findById(inv.projectId)
    .select("key name")
    .lean<{ key: string; name: string }>();
  if (!project) return null;

  let state: InvitationLanding["state"];
  if (inv.status !== "pending") {
    state = "invalid";
  } else if (inv.expiresAt.getTime() <= Date.now()) {
    state = "expired";
  } else {
    state = "valid";
  }

  return {
    email: inv.email,
    role: inv.role,
    projectKey: project.key,
    projectName: project.name,
    state,
  };
}

/** claim ทุกคำเชิญ pending ของอีเมลนี้ตอน sign-in — คืนจำนวนที่ claim */
export async function claimPendingInvitations(
  userId: string,
  email: string,
): Promise<number> {
  await connectDB();
  const now = new Date();
  const invites = await Invitation.find({
    email: normalizeEmail(email),
    status: "pending",
    expiresAt: { $gt: now },
  });

  let claimed = 0;
  for (const inv of invites) {
    await addMemberIfAbsent(inv.projectId, userId, inv.role);
    inv.status = "accepted";
    inv.acceptedBy = new Types.ObjectId(userId);
    inv.acceptedAt = now;
    await inv.save();
    claimed++;
  }
  return claimed;
}
```

- [ ] **Step 2: typecheck**

Run: `npm run typecheck`
Expected: ผ่าน

- [ ] **Step 3: Commit**

```bash
git add src/server/services/invitation.service.ts
git commit -m "feat(invite): service เชิญ/ลิสต์/ยกเลิก/ยอมรับ/claim คำเชิญ"
```

---

### Task 7: Wire NextAuth events (claim + org)

**Files:**

- Modify: `src/server/auth/auth.ts`

**Interfaces:**

- Consumes: `ensureUserOrg` (Task 4), `claimPendingInvitations` (Task 6)

- [ ] **Step 1: เพิ่ม import + `events`**

แก้ `src/server/auth/auth.ts` — เพิ่ม import:

```ts
import { ensureUserOrg } from "@/server/services/auth.service";
import { claimPendingInvitations } from "@/server/services/invitation.service";
```

เพิ่ม `events` เข้าไปใน object ที่ส่งให้ `NextAuth({ ... })` (วางต่อจาก `providers: [...]`):

```ts
  events: {
    // OAuth: adapter สร้าง user ใหม่ → ผูกองค์กร default
    async createUser({ user }) {
      if (!user.id) return;
      try {
        await ensureUserOrg(user.id);
      } catch (err) {
        console.error("[events.createUser] ensureUserOrg failed", err);
      }
    },
    // ทุกครั้งที่ล็อกอินสำเร็จ → claim คำเชิญที่อีเมลตรง (ไม่บล็อกล็อกอินถ้าพลาด)
    async signIn({ user }) {
      if (!user.id || !user.email) return;
      try {
        await claimPendingInvitations(user.id, user.email);
      } catch (err) {
        console.error("[events.signIn] claimPendingInvitations failed", err);
      }
    },
  },
```

- [ ] **Step 2: typecheck**

Run: `npm run typecheck`
Expected: ผ่าน

- [ ] **Step 3: Commit**

```bash
git add src/server/auth/auth.ts
git commit -m "feat(invite): ผูก org ตอน createUser + claim คำเชิญตอน signIn (รองรับ OAuth)"
```

---

### Task 8: Server actions (settings + accept)

**Files:**

- Modify: `src/app/(app)/projects/[projectKey]/settings/actions.ts`
- Create: `src/app/invite/[token]/actions.ts`

**Interfaces:**

- Consumes: services (Task 5, 6); `auth` จาก `@/server/auth/auth`
- Produces (settings/actions.ts):
  - `inviteMemberAction(projectKey, _prev, formData): Promise<FormState & { added?: string; pending?: { token: string; email: string } }>`
  - `changeMemberRoleAction(projectKey, targetUserId, role): Promise<{ ok: true } | { error: string }>`
  - `removeMemberAction(projectKey, targetUserId): Promise<{ ok: true } | { error: string }>`
  - `revokeInvitationAction(projectKey, invitationId): Promise<{ ok: true } | { error: string }>`
- Produces (invite/[token]/actions.ts): `acceptInvitationAction(token): Promise<{ error: string } | void>`

- [ ] **Step 1: เพิ่ม actions ใน settings/actions.ts**

ต่อท้าย `src/app/(app)/projects/[projectKey]/settings/actions.ts` (import เพิ่มด้านบน):

```ts
import {
  updateProjectMemberRole,
  removeProjectMember,
} from "@/server/services/project.service";
import {
  inviteToProject,
  revokeInvitation,
} from "@/server/services/invitation.service";
```

ฟังก์ชันใหม่:

```ts
/** ผลลัพธ์ของ inviteMemberAction — ต่อยอด FormState */
export interface InviteFormState extends FormState {
  added?: string; // ชื่อคนที่เพิ่มเข้าทันที
  pending?: { token: string; email: string }; // คนที่ยังไม่มีบัญชี
}

export async function inviteMemberAction(
  projectKey: string,
  _prev: InviteFormState,
  formData: FormData,
): Promise<InviteFormState> {
  const { userId } = await requireUser();
  const input = {
    email: formData.get("email"),
    role: formData.get("role"),
  };
  try {
    const result = await inviteToProject(projectKey, input, userId);
    revalidatePath(`/projects/${projectKey}/settings`);
    if (result.status === "added") return { added: result.name };
    return { pending: { token: result.token, email: result.email } };
  } catch (err) {
    if (err instanceof z.ZodError) return { fieldErrors: zodFieldErrors(err) };
    if (isAppError(err)) {
      return {
        error: err.message,
        fieldErrors: err.field ? { [err.field]: err.message } : undefined,
      };
    }
    console.error("[inviteMemberAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}

export async function changeMemberRoleAction(
  projectKey: string,
  targetUserId: string,
  role: string,
): Promise<{ ok: true } | { error: string }> {
  const { userId } = await requireUser();
  try {
    await updateProjectMemberRole(projectKey, targetUserId, role, userId);
    revalidatePath(`/projects/${projectKey}/settings`);
    return { ok: true };
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[changeMemberRoleAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}

export async function removeMemberAction(
  projectKey: string,
  targetUserId: string,
): Promise<{ ok: true } | { error: string }> {
  const { userId } = await requireUser();
  try {
    await removeProjectMember(projectKey, targetUserId, userId);
    revalidatePath(`/projects/${projectKey}/settings`);
    return { ok: true };
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[removeMemberAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}

export async function revokeInvitationAction(
  projectKey: string,
  invitationId: string,
): Promise<{ ok: true } | { error: string }> {
  const { userId } = await requireUser();
  try {
    await revokeInvitation(invitationId, userId);
    revalidatePath(`/projects/${projectKey}/settings`);
    return { ok: true };
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[revokeInvitationAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
}
```

- [ ] **Step 2: สร้าง accept action**

`src/app/invite/[token]/actions.ts`:

```ts
"use server";

import { redirect } from "next/navigation";

import { auth } from "@/server/auth/auth";
import { acceptInvitation } from "@/server/services/invitation.service";
import { isAppError, errors } from "@/server/errors/AppError";

export async function acceptInvitationAction(
  token: string,
): Promise<{ error: string } | void> {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    throw errors.unauthenticated();
  }
  let projectKey: string;
  try {
    const res = await acceptInvitation(
      token,
      session.user.id,
      session.user.email,
    );
    projectKey = res.projectKey;
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[acceptInvitationAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }
  redirect(`/projects/${projectKey}/board`);
}
```

- [ ] **Step 3: typecheck**

Run: `npm run typecheck`
Expected: ผ่าน

- [ ] **Step 4: Commit**

```bash
git add "src/app/(app)/projects/[projectKey]/settings/actions.ts" "src/app/invite/[token]/actions.ts"
git commit -m "feat(invite): server actions เชิญ/เปลี่ยนบทบาท/เอาออก/ยกเลิก/ยอมรับ"
```

---

### Task 9: MembersManager client component

**Files:**

- Create: `src/components/project/MembersManager.tsx`

**Interfaces:**

- Consumes: actions (Task 8); `Modal` (`@/components/ui/Modal`); `Avatar` (`@/components/ui/Avatar`); `PROJECT_ROLES`, `ProjectRole` (rbac)
- Produces: `MembersManager` (default-less named export), `MemberRow` type

- [ ] **Step 1: เขียน component**

`src/components/project/MembersManager.tsx`:

```tsx
"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Modal } from "@/components/ui/Modal";
import { Avatar } from "@/components/ui/Avatar";
import { PROJECT_ROLES, type ProjectRole } from "@/server/auth/rbac";
import {
  inviteMemberAction,
  changeMemberRoleAction,
  removeMemberAction,
  revokeInvitationAction,
  type InviteFormState,
} from "@/app/(app)/projects/[projectKey]/settings/actions";

export interface MemberRow {
  id: string;
  name: string;
  image: string | null;
  role: ProjectRole;
}

interface PendingInvite {
  id: string;
  email: string;
  role: ProjectRole;
  token: string;
}

const initialInvite: InviteFormState = {};
const inputClass =
  "rounded-md border border-border bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-accent";

function inviteLink(token: string): string {
  if (typeof window === "undefined") return `/invite/${token}`;
  return `${window.location.origin}/invite/${token}`;
}

export function MembersManager({
  projectKey,
  members,
  invitations,
  currentUserId,
  canManage,
}: {
  projectKey: string;
  members: MemberRow[];
  invitations: PendingInvite[];
  currentUserId: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [addOpen, setAddOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<MemberRow | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  const adminCount = useMemo(
    () => members.filter((m) => m.role === "Admin").length,
    [members],
  );
  const isLastAdmin = (m: MemberRow) => m.role === "Admin" && adminCount === 1;

  function changeRole(targetUserId: string, role: string) {
    setRowError(null);
    startTransition(async () => {
      const res = await changeMemberRoleAction(projectKey, targetUserId, role);
      if ("error" in res) setRowError(res.error);
      else router.refresh();
    });
  }

  function confirmRemove() {
    if (!removeTarget) return;
    const target = removeTarget;
    setRemoveTarget(null);
    setRowError(null);
    startTransition(async () => {
      const res = await removeMemberAction(projectKey, target.id);
      if ("error" in res) setRowError(res.error);
      else router.refresh();
    });
  }

  function revoke(invitationId: string) {
    setRowError(null);
    startTransition(async () => {
      const res = await revokeInvitationAction(projectKey, invitationId);
      if ("error" in res) setRowError(res.error);
      else router.refresh();
    });
  }

  return (
    <section className="mt-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground/70">
          สมาชิก ({members.length})
        </h2>
        {canManage && (
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
          >
            + เพิ่มสมาชิก
          </button>
        )}
      </div>

      {rowError && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
          {rowError}
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-2.5">
            <Avatar id={m.id} name={m.name} image={m.image} size="sm" />
            <span className="flex-1 text-sm font-medium">
              {m.name}
              {m.id === currentUserId && (
                <span className="ml-1 text-xs text-muted">(คุณ)</span>
              )}
            </span>
            {canManage ? (
              <>
                <select
                  value={m.role}
                  disabled={isPending}
                  onChange={(e) => changeRole(m.id, e.target.value)}
                  className={`${inputClass} py-1`}
                  aria-label={`บทบาทของ ${m.name}`}
                >
                  {PROJECT_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setRemoveTarget(m)}
                  disabled={isPending || isLastAdmin(m)}
                  title={
                    isLastAdmin(m) ? "ต้องมี Admin อย่างน้อย 1 คน" : undefined
                  }
                  className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-500/10 disabled:opacity-30"
                >
                  เอาออก
                </button>
              </>
            ) : (
              <span className="rounded bg-foreground/10 px-2 py-0.5 text-xs text-foreground/60">
                {m.role}
              </span>
            )}
          </li>
        ))}
      </ul>

      {canManage && invitations.length > 0 && (
        <div className="mt-2 flex flex-col gap-2">
          <h3 className="text-xs font-semibold text-muted">
            คำเชิญที่รออยู่ ({invitations.length})
          </h3>
          <ul className="flex flex-col gap-1.5">
            {invitations.map((inv) => (
              <li
                key={inv.id}
                className="flex items-center gap-2 rounded-md border border-dashed border-border px-3 py-2 text-sm"
              >
                <span className="flex-1">{inv.email}</span>
                <span className="rounded bg-foreground/10 px-2 py-0.5 text-xs text-foreground/60">
                  {inv.role}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    navigator.clipboard?.writeText(inviteLink(inv.token))
                  }
                  className="rounded px-2 py-1 text-xs text-accent hover:bg-accent-soft"
                >
                  คัดลอกลิงก์
                </button>
                <button
                  type="button"
                  onClick={() => revoke(inv.id)}
                  disabled={isPending}
                  className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-500/10 disabled:opacity-40"
                >
                  ยกเลิก
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <AddMemberModal
        projectKey={projectKey}
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onDone={() => router.refresh()}
      />

      <Modal
        open={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        title="เอาสมาชิกออก"
        size="sm"
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm">
            เอา <strong>{removeTarget?.name}</strong> ออกจากโปรเจกต์นี้?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRemoveTarget(null)}
              className="rounded-md border border-border px-3 py-2 text-sm hover:bg-surface-hover"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={confirmRemove}
              className="rounded-md bg-red-600 px-3 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              เอาออก
            </button>
          </div>
        </div>
      </Modal>
    </section>
  );
}

function AddMemberModal({
  projectKey,
  open,
  onClose,
  onDone,
}: {
  projectKey: string;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState(
    inviteMemberAction.bind(null, projectKey),
    initialInvite,
  );

  return (
    <Modal open={open} onClose={onClose} title="เพิ่มสมาชิก" size="sm">
      <form action={formAction} className="flex flex-col gap-3" noValidate>
        {state.error && (
          <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
            {state.error}
          </p>
        )}

        {state.added && (
          <p className="rounded-md bg-green-50 px-3 py-2 text-xs text-green-700">
            เพิ่ม {state.added} เข้าโปรเจกต์แล้ว
          </p>
        )}

        {state.pending && (
          <div className="flex flex-col gap-1 rounded-md bg-accent-soft px-3 py-2 text-xs">
            <span>
              {state.pending.email} ยังไม่มีบัญชี — ส่งลิงก์นี้ให้เขาสมัคร:
            </span>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={inviteLink(state.pending.token)}
                className={`${inputClass} flex-1 py-1 text-xs`}
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                type="button"
                onClick={() =>
                  navigator.clipboard?.writeText(
                    inviteLink(state.pending!.token),
                  )
                }
                className="rounded-md bg-accent px-2 py-1 text-white"
              >
                คัดลอก
              </button>
            </div>
          </div>
        )}

        <label className="flex flex-col gap-1 text-sm">
          <span>อีเมล</span>
          <input
            name="email"
            type="email"
            required
            className={inputClass}
            placeholder="name@example.com"
          />
          {state.fieldErrors?.email && (
            <span className="text-xs text-red-600">
              {state.fieldErrors.email}
            </span>
          )}
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span>บทบาท</span>
          <select name="role" defaultValue="Member" className={inputClass}>
            {PROJECT_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-border px-3 py-2 text-sm hover:bg-surface-hover"
          >
            ปิด
          </button>
          <button
            type="submit"
            disabled={pending}
            className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {pending ? "กำลังเชิญ…" : "เชิญ"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
```

หมายเหตุ: หลัง invite สำเร็จเรียก `onDone`/`router.refresh` ให้รายการคำเชิญอัปเดต — ผู้ใช้กด "ปิด" เองเพื่อเห็นผล `state.added`/`state.pending` ก่อน (ตั้งใจไม่ปิด modal อัตโนมัติ)

- [ ] **Step 2: typecheck + lint**

Run: `npm run typecheck && npm run lint`
Expected: ผ่าน

- [ ] **Step 3: Commit**

```bash
git add src/components/project/MembersManager.tsx
git commit -m "feat(invite): MembersManager — เพิ่ม/เปลี่ยนบทบาท/เอาออก/คำเชิญค้าง"
```

---

### Task 10: ต่อ MembersManager เข้าหน้า settings

**Files:**

- Modify: `src/app/(app)/projects/[projectKey]/settings/page.tsx`

**Interfaces:**

- Consumes: `MembersManager`, `MemberRow` (Task 9); `listProjectInvitations` (Task 6)

- [ ] **Step 1: แก้ page.tsx**

แทน import block + section สมาชิกเดิม:

เพิ่ม import:

```ts
import {
  MembersManager,
  type MemberRow,
} from "@/components/project/MembersManager";
import { listProjectInvitations } from "@/server/services/invitation.service";
import { roleAtLeast } from "@/server/auth/rbac";
```

ลบ import `Avatar` ถ้าไม่ได้ใช้ที่อื่นในไฟล์ (section สมาชิกเดิมย้ายไป MembersManager แล้ว)

ในตัว component หลัง `const canEdit = ...`:

```ts
const canManage = roleAtLeast(role, "Manager");
const memberRows: MemberRow[] = project.members.map((m) => {
  const id = m.userId.toString();
  const info = memberById.get(id);
  return {
    id,
    name: info?.name ?? id,
    image: info?.image ?? null,
    role: m.role,
  };
});
const invitations = canManage
  ? await listProjectInvitations(project.key, userId)
  : [];
```

แทนทั้ง `<section>...สมาชิก...</section>` เดิม ด้วย:

```tsx
<MembersManager
  projectKey={project.key}
  members={memberRows}
  invitations={invitations}
  currentUserId={userId}
  canManage={canManage}
/>
```

- [ ] **Step 2: typecheck + lint**

Run: `npm run typecheck && npm run lint`
Expected: ผ่าน (ยืนยันไม่มี import ค้าง เช่น `Avatar` ที่ไม่ได้ใช้แล้ว)

- [ ] **Step 3: Commit**

```bash
git add "src/app/(app)/projects/[projectKey]/settings/page.tsx"
git commit -m "feat(invite): ต่อ MembersManager + โหลดคำเชิญค้างในหน้า settings"
```

---

### Task 11: หน้ารับคำเชิญ `/invite/[token]`

**Files:**

- Create: `src/app/invite/[token]/page.tsx`
- Create: `src/components/project/AcceptInviteButton.tsx`

**Interfaces:**

- Consumes: `getInvitationLanding` (Task 6); `auth` (`@/server/auth/auth`); `acceptInvitationAction` (Task 8)

- [ ] **Step 1: สร้าง client ปุ่มยอมรับ**

`src/components/project/AcceptInviteButton.tsx`:

```tsx
"use client";

import { useState, useTransition } from "react";

import { acceptInvitationAction } from "@/app/invite/[token]/actions";

export function AcceptInviteButton({ token }: { token: string }) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function accept() {
    setError(null);
    startTransition(async () => {
      const res = await acceptInvitationAction(token);
      // สำเร็จ → action redirect (ไม่คืนค่า); คืนค่ามา = error
      if (res && "error" in res) setError(res.error);
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {error && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={accept}
        disabled={isPending}
        className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
      >
        {isPending ? "กำลังเข้าร่วม…" : "เข้าร่วมโปรเจกต์"}
      </button>
    </div>
  );
}
```

- [ ] **Step 2: สร้างหน้า landing**

`src/app/invite/[token]/page.tsx`:

```tsx
import Link from "next/link";

import { auth } from "@/server/auth/auth";
import { getInvitationLanding } from "@/server/services/invitation.service";
import { normalizeEmail } from "@/server/services/invitation-logic";
import { AcceptInviteButton } from "@/components/project/AcceptInviteButton";

interface Props {
  params: Promise<{ token: string }>;
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-background p-6 shadow-sm">
        {children}
      </div>
    </main>
  );
}

export default async function InvitePage({ params }: Props) {
  const { token } = await params;
  const invite = await getInvitationLanding(token);

  if (!invite || invite.state === "invalid") {
    return (
      <Card>
        <h1 className="text-lg font-semibold">คำเชิญนี้ใช้ไม่ได้แล้ว</h1>
        <p className="text-sm text-muted">
          ลิงก์อาจถูกยกเลิก ใช้ไปแล้ว หรือไม่ถูกต้อง
        </p>
        <Link href="/" className="text-sm text-accent hover:underline">
          กลับหน้าแรก
        </Link>
      </Card>
    );
  }

  if (invite.state === "expired") {
    return (
      <Card>
        <h1 className="text-lg font-semibold">คำเชิญหมดอายุแล้ว</h1>
        <p className="text-sm text-muted">
          ขอให้ผู้ดูแลโปรเจกต์ {invite.projectName} ส่งคำเชิญใหม่
        </p>
        <Link href="/" className="text-sm text-accent hover:underline">
          กลับหน้าแรก
        </Link>
      </Card>
    );
  }

  const session = await auth();
  const header = (
    <>
      <h1 className="text-lg font-semibold">คุณถูกเชิญเข้าโปรเจกต์</h1>
      <p className="text-sm">
        <strong>{invite.projectName}</strong> — บทบาท{" "}
        <span className="rounded bg-foreground/10 px-2 py-0.5 text-xs">
          {invite.role}
        </span>
      </p>
    </>
  );

  // ยังไม่ล็อกอิน
  if (!session?.user?.id) {
    return (
      <Card>
        {header}
        <p className="text-sm text-muted">
          เข้าสู่ระบบหรือสมัครด้วยอีเมล <strong>{invite.email}</strong>{" "}
          เพื่อเข้าร่วม แล้วระบบจะเพิ่มคุณเข้าโปรเจกต์ให้อัตโนมัติ
        </p>
        <div className="flex gap-2">
          <Link
            href="/?auth=login"
            className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white"
          >
            เข้าสู่ระบบ
          </Link>
          <Link
            href="/?auth=register"
            className="rounded-md border border-border px-4 py-2 text-sm hover:bg-surface-hover"
          >
            สมัครสมาชิก
          </Link>
        </div>
      </Card>
    );
  }

  // ล็อกอินแล้ว แต่อีเมลไม่ตรง
  if (normalizeEmail(session.user.email ?? "") !== invite.email) {
    return (
      <Card>
        {header}
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
          คำเชิญนี้สำหรับ <strong>{invite.email}</strong> แต่คุณล็อกอินเป็น{" "}
          <strong>{session.user.email}</strong> —
          กรุณาออกจากระบบแล้วเข้าใหม่ด้วยอีเมลที่ถูกเชิญ
        </p>
      </Card>
    );
  }

  // ล็อกอิน + อีเมลตรง
  return (
    <Card>
      {header}
      <AcceptInviteButton token={token} />
    </Card>
  );
}
```

- [ ] **Step 3: typecheck + lint + build**

Run: `npm run typecheck && npm run lint && npm run build`
Expected: ผ่านทั้งหมด (build ยืนยัน route `/invite/[token]` ขึ้นถูกและอยู่นอก `(app)` group)

- [ ] **Step 4: Commit**

```bash
git add "src/app/invite/[token]/page.tsx" src/components/project/AcceptInviteButton.tsx
git commit -m "feat(invite): หน้ารับคำเชิญ /invite/[token] (ล็อกอิน/สมัคร/ยอมรับ)"
```

---

## Manual verification (หลังทำครบ — ต้อง restart dev server ก่อน)

รันบนพอร์ต 3100 ล็อกอิน demo@peng.local / password123:

1. ไปหน้า **ตั้งค่าโปรเจกต์** → กด "เพิ่มสมาชิก" → กรอกอีเมลที่**มีบัญชีแล้ว** → เห็น "เพิ่ม X เข้าโปรเจกต์แล้ว" และแถวสมาชิกเพิ่มขึ้น
2. เชิญอีเมลที่**ยังไม่มีบัญชี** → เห็นลิงก์ให้คัดลอก + แถว "คำเชิญที่รออยู่"
3. เปิดลิงก์ `/invite/<token>` แบบ**ยังไม่ล็อกอิน** → เห็นการ์ดเชิญ + ปุ่มเข้าสู่ระบบ/สมัคร
4. สมัครด้วยอีเมลที่ถูกเชิญ → ล็อกอินเสร็จ → ไปดูโปรเจกต์ในลิสต์ (claim อัตโนมัติ)
5. เปลี่ยนบทบาทสมาชิกผ่าน dropdown → refresh เห็นค่าใหม่
6. ลอง "เอาออก" Admin คนเดียว → ปุ่ม disable (กันไว้); ลองลด Admin คนสุดท้ายเป็น Member → error "ต้องมี Admin อย่างน้อย 1 คน"
7. "ยกเลิก" คำเชิญค้าง → หายจากรายการ; เปิดลิงก์เดิม → "คำเชิญนี้ใช้ไม่ได้แล้ว"

---

## Self-Review (ทำแล้ว)

- **Spec coverage:** A(Task 2) B(Task 4) C(Task 6,7) D(Task 5,6) E→server actions(Task 8, ดูหมายเหตุเบี่ยง) F(Task 9,10,11) G(Task 1) H(ทุก task) ครบ
- **Placeholder scan:** ไม่มี TODO/TBD — โค้ดทุก step เต็ม
- **Type consistency:** `InviteResult`/`InviteFormState`/`MemberRow`/`InvitationView` ใช้ชื่อตรงกันข้าม task; `addMemberIfAbsent`, `canGrantRole`, `isLastAdmin`, `normalizeEmail`, `expiryFromNow`, `isInvitationClaimable` signature ตรงกันระหว่าง Task 1 → 5 → 6

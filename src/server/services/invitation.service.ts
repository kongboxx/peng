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

    // addMemberIfAbsent เป็น atomic — ถ้ามีคน add แข่งกันเข้ามาระหว่าง pre-check
    // กับตรงนี้พอดี ผลลัพธ์จริงคือ "ไม่ได้ push" (false) ต้องเช็คไม่งั้นจะสร้าง
    // Invitation แบบ accepted พร้อม role ที่ขอไว้ทั้งที่ role จริงเป็นของคนอื่น
    const added = await addMemberIfAbsent(
      project._id,
      user._id.toString(),
      role,
    );
    if (!added) throw errors.conflict("ผู้ใช้นี้เป็นสมาชิกอยู่แล้ว");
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
  try {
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
  } catch (err) {
    // race: สอง request upsert คำเชิญ pending เดิมพร้อมกัน ชน partial-unique index
    if ((err as { code?: number }).code === 11000) {
      throw errors.conflict(
        "มีคำเชิญที่ค้างอยู่สำหรับอีเมลนี้ในโปรเจกต์นี้แล้ว",
      );
    }
    throw err;
  }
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
  // กัน token ว่าง/undefined หลุดมาจาก route param แล้วดันไปแมตช์เอกสารโดยบังเอิญ
  if (!token) throw errors.notFound("ไม่พบคำเชิญนี้");

  await connectDB();
  const inv = await Invitation.findOne({ token });
  if (!inv || inv.status === "revoked") {
    throw errors.notFound("ไม่พบคำเชิญนี้");
  }
  // เช็คอีเมลผูกก่อนเสมอ — เป็น security core ของฟังก์ชันนี้ ต้องผ่านไม่ว่า
  // คำเชิญจะอยู่สถานะไหน (รวมถึงกรณี accepted ด้านล่างที่ต้องรู้ตัวตนผู้เรียกก่อนตัดสิน)
  if (normalizeEmail(userEmail) !== inv.email) {
    throw errors.forbidden("คำเชิญนี้สำหรับอีเมลอื่น");
  }
  // เช็คหมดอายุเฉพาะตอนยัง pending ผ่าน helper กลาง (ไม่ inline expiry เอง) —
  // ถ้า accepted ไปแล้วให้ไปตัดสินที่ branch ด้านล่างแทน (isInvitationClaimable
  // จะ false เสมอเมื่อ status ไม่ใช่ pending อยู่แล้ว จึงต้อง guard ด้วย status)
  if (
    inv.status === "pending" &&
    !isInvitationClaimable(inv.status, inv.expiresAt, new Date())
  ) {
    throw errors.unprocessable("คำเชิญนี้หมดอายุแล้ว");
  }

  // เช็คโปรเจกต์มีอยู่จริงและยังไม่ถูก soft-delete ก่อน mutate สถานะคำเชิญ กันปล่อย
  // คำเชิญค้างเป็น accepted ทั้งที่โปรเจกต์ถูกลบไปแล้วและไม่มีการเพิ่มสมาชิกจริง
  const project = await Project.findOne({ _id: inv.projectId, deletedAt: null })
    .select("key")
    .lean<{ key: string }>();
  if (!project) throw errors.notFound("ไม่พบโปรเจกต์");

  if (inv.status === "accepted") {
    // journey หลัก: ผู้ใช้เพิ่งสมัคร/ล็อกอิน → NextAuth signIn event เรียก
    // claimPendingInvitations ไปก่อนแล้ว (mark accepted + เพิ่ม member ให้แล้ว)
    // แล้วหน้า /invite/[token] ถึงเรียก acceptInvitation ตามหลัง — ถ้าเป็นคนเดียวกัน
    // ต้องถือว่าสำเร็จ ไม่ใช่ 409 ถ้าเป็นคนละคน (คนละ acceptedBy) ถึงจะถือว่าชนกันจริง
    if (inv.acceptedBy?.toString() === userId) {
      // เผื่อ addMemberIfAbsent เคยพลาดตอน transition ไป accepted ครั้งก่อน (เช่น
      // error ชั่วคราวหลัง findOneAndUpdate สำเร็จ) — ทุก retry ที่เข้า branch นี้
      // ต้องยังพยายามเพิ่ม member ซ้ำได้เสมอ ไม่งั้นผู้ใช้จะติดค้าง "accepted แต่
      // ไม่ได้เป็นสมาชิก" ถาวร เพราะ branch นี้ return ก่อนถึงบรรทัด addMemberIfAbsent
      // ด้านล่าง — ฟังก์ชันนี้ idempotent (atomic conditional $push) เรียกซ้ำได้ปลอดภัย
      await addMemberIfAbsent(inv.projectId, userId, inv.role);
      return { projectKey: project.key };
    }
    throw errors.conflict("คำเชิญนี้ถูกใช้ไปแล้ว");
  }

  // transition แบบ atomic (conditional update) กัน double-click / race กับ
  // claimPendingInvitations ที่แข่งกันอ่าน status:"pending" พร้อมกันแล้วเขียนทับกัน
  const updated = await Invitation.findOneAndUpdate(
    { _id: inv._id, status: "pending" },
    {
      $set: {
        status: "accepted",
        acceptedBy: new Types.ObjectId(userId),
        acceptedAt: new Date(),
      },
    },
    { new: true },
  );

  if (!updated) {
    // แพ้ race — มีคนอื่น (หรือ claim ตอน sign-in) transition ไปก่อนแล้ว
    const fresh = await Invitation.findById(inv._id).lean<IInvitation>();
    if (fresh?.acceptedBy?.toString() === userId) {
      await addMemberIfAbsent(inv.projectId, userId, inv.role);
      return { projectKey: project.key };
    }
    throw errors.conflict("คำเชิญนี้ถูกใช้ไปแล้ว");
  }

  await addMemberIfAbsent(inv.projectId, userId, inv.role);
  return { projectKey: project.key };
}

/** ข้อมูลไว้ render หน้า /invite/[token] (ไม่ต้องล็อกอินก็อ่านได้) */
export async function getInvitationLanding(
  token: string,
): Promise<InvitationLanding | null> {
  if (!token) return null;

  await connectDB();
  const inv = await Invitation.findOne({ token }).lean<IInvitation>();
  if (!inv) return null;

  // กันโปรเจกต์ที่ถูก soft-delete แล้ว — ถือเป็น landing ใช้ไม่ได้เหมือน state
  // "invalid" (หน้า /invite/[token] ปฏิบัติ null เหมือนกับ state "invalid" อยู่แล้ว)
  const project = await Project.findOne({ _id: inv.projectId, deletedAt: null })
    .select("key name")
    .lean<{ key: string; name: string }>();
  if (!project) return null;

  // claimable ผ่าน helper กลางก่อน แล้วค่อยแยกว่าทำไมถึง claim ไม่ได้ (expired vs invalid)
  let state: InvitationLanding["state"];
  if (isInvitationClaimable(inv.status, inv.expiresAt, new Date())) {
    state = "valid";
  } else if (inv.status === "pending") {
    state = "expired";
  } else {
    state = "invalid";
  }

  return {
    email: inv.email,
    role: inv.role,
    projectKey: project.key,
    projectName: project.name,
    state,
  };
}

/**
 * claim ทุกคำเชิญ pending ของอีเมลนี้ตอน sign-in — คืนจำนวนที่ claim
 * เรียกจาก NextAuth events.signIn ทุกครั้งที่ล็อกอิน (Task 7): ต้อง idempotent
 * และห้าม throw หลุดออกไปจนบล็อกการล็อกอินจริง — คำเชิญที่ claim พลาดถูกข้ามและ log ไว้
 */
export async function claimPendingInvitations(
  userId: string,
  email: string,
): Promise<number> {
  // ตรวจ userId ให้เป็น ObjectId ที่ใช้ได้ก่อน — ถ้า malformed หลุดเข้ามาจาก
  // NextAuth session ให้ log แล้วคืน 0 ทันที ไม่ต้องวนลูปพยายามซ้ำต่ออีเมล
  let actorObjectId: Types.ObjectId;
  try {
    actorObjectId = new Types.ObjectId(userId);
  } catch (err) {
    console.error("[claimPendingInvitations] userId ไม่ถูกต้อง", userId, err);
    return 0;
  }

  // เฉพาะช่วง connect/query เท่านั้นที่ครอบ try กว้าง (ต้อง non-throwing เสมอ
  // เพราะรันใน NextAuth events.signIn ห้ามบล็อกการล็อกอินจริง) ส่วน error ต่อ
  // รายการคำเชิญให้ inner catch ในลูปด้านล่างจัดการแยกกันไป ไม่ปนกับที่นี่
  let invites: Awaited<ReturnType<typeof Invitation.find>>;
  try {
    await connectDB();
    invites = await Invitation.find({
      email: normalizeEmail(email),
      status: "pending",
      expiresAt: { $gt: new Date() },
    });
  } catch (err) {
    console.error(
      "[claimPendingInvitations] เชื่อมต่อ/ค้นหาคำเชิญล้มเหลว",
      err,
    );
    return 0;
  }

  let claimed = 0;
  for (const inv of invites) {
    try {
      // ข้ามคำเชิญของโปรเจกต์ที่ถูก soft-delete ไปแล้ว — ไม่เพิ่มสมาชิกเข้า
      // โปรเจกต์ที่ไม่มีจริง และไม่ throw ออกไปบล็อก sign-in
      const project = await Project.findOne({
        _id: inv.projectId,
        deletedAt: null,
      })
        .select("_id")
        .lean<{ _id: Types.ObjectId }>();
      if (!project) continue;

      await addMemberIfAbsent(inv.projectId, userId, inv.role);
      inv.status = "accepted";
      inv.acceptedBy = actorObjectId;
      inv.acceptedAt = new Date();
      await inv.save();
      claimed++;
    } catch (err) {
      console.error(
        "[claimPendingInvitations] claim คำเชิญล้มเหลว",
        inv._id.toString(),
        err,
      );
    }
  }
  return claimed;
}

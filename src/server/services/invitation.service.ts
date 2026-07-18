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
  await connectDB();
  const inv = await Invitation.findOne({ token });
  if (!inv || inv.status === "revoked") {
    throw errors.notFound("ไม่พบคำเชิญนี้");
  }
  // กันยอมรับซ้ำ: คำเชิญนี้ถูก accept ไปแล้ว (double-click / claim ตอน sign-in ไปก่อนแล้ว)
  if (inv.status === "accepted") {
    throw errors.conflict("คำเชิญนี้ถูกใช้ไปแล้ว");
  }
  // ถึงตรงนี้ status ต้องเป็น "pending" — เช็คว่ายัง claim ได้ผ่าน helper กลาง (ไม่ inline expiry เอง)
  if (!isInvitationClaimable(inv.status, inv.expiresAt, new Date())) {
    throw errors.unprocessable("คำเชิญนี้หมดอายุแล้ว");
  }
  if (normalizeEmail(userEmail) !== inv.email) {
    throw errors.forbidden("คำเชิญนี้สำหรับอีเมลอื่น");
  }

  // เช็คโปรเจกต์มีอยู่จริงก่อน mutate สถานะคำเชิญ กันปล่อยคำเชิญค้างเป็น accepted
  // ทั้งที่โปรเจกต์ถูกลบไปแล้วและไม่มีการเพิ่มสมาชิกจริง
  const project = await Project.findById(inv.projectId)
    .select("key")
    .lean<{ key: string }>();
  if (!project) throw errors.notFound("ไม่พบโปรเจกต์");

  await addMemberIfAbsent(inv.projectId, userId, inv.role);
  inv.status = "accepted";
  inv.acceptedBy = new Types.ObjectId(userId);
  inv.acceptedAt = new Date();
  await inv.save();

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
  try {
    await connectDB();
    const invites = await Invitation.find({
      email: normalizeEmail(email),
      status: "pending",
      expiresAt: { $gt: new Date() },
    });

    let claimed = 0;
    for (const inv of invites) {
      try {
        await addMemberIfAbsent(inv.projectId, userId, inv.role);
        inv.status = "accepted";
        inv.acceptedBy = new Types.ObjectId(userId);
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
  } catch (err) {
    console.error("[claimPendingInvitations] เกิดข้อผิดพลาดไม่คาดคิด", err);
    return 0;
  }
}

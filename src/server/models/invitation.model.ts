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

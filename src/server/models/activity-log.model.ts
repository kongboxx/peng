import mongoose, { Schema, type Model, type Types } from "mongoose";

/**
 * activityLog — บันทึกทุกการเปลี่ยนแปลงสำคัญของ issue (FR-016 / US-009 activity tab).
 * ยืดหยุ่น: 1 record = 1 field ที่เปลี่ยน (from → to) หรือ event เช่น "created".
 */
export const ACTIVITY_ACTIONS = [
  "created",
  "updated",
  "transition",
  "commented",
  "assigned",
] as const;
export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

export interface IActivityLog {
  _id: Types.ObjectId;
  issueId: Types.ObjectId;
  projectId: Types.ObjectId;
  actorId: Types.ObjectId;
  action: ActivityAction;
  /** field ที่เปลี่ยน (เช่น "status", "assigneeId", "summary") — ว่างได้ถ้าเป็น event ระดับ issue */
  field?: string | null;
  /** ค่าเดิม/ใหม่ เก็บเป็น string อ่านง่าย (denormalize label ไว้เลยเมื่อทำได้) */
  from?: string | null;
  to?: string | null;
  createdAt: Date;
}

const activityLogSchema = new Schema<IActivityLog>(
  {
    issueId: { type: Schema.Types.ObjectId, ref: "Issue", required: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    action: { type: String, enum: ACTIVITY_ACTIONS, required: true },
    field: { type: String, default: null },
    from: { type: String, default: null },
    to: { type: String, default: null },
    createdAt: { type: Date, required: true, default: () => new Date() },
  },
  { timestamps: false },
);

activityLogSchema.index({ issueId: 1, createdAt: -1 });
activityLogSchema.index({ projectId: 1, createdAt: -1 });

export const ActivityLog: Model<IActivityLog> =
  (mongoose.models.ActivityLog as Model<IActivityLog>) ??
  mongoose.model<IActivityLog>("ActivityLog", activityLogSchema);

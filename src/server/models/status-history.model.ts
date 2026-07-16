import mongoose, { Schema, type Model, type Types } from "mongoose";

/**
 * statusHistory — log ทุกครั้งที่ issue เปลี่ยน status (FR-005, สำคัญต่อ report/burndown).
 * เขียนคู่กับ transition ใน transaction เดียว (BR-003).
 */
export interface IStatusHistory {
  _id: Types.ObjectId;
  issueId: Types.ObjectId;
  projectId: Types.ObjectId;
  fromStatusId?: Types.ObjectId | null;
  toStatusId: Types.ObjectId;
  actorId: Types.ObjectId;
  changedAt: Date;
}

const statusHistorySchema = new Schema<IStatusHistory>(
  {
    issueId: { type: Schema.Types.ObjectId, ref: "Issue", required: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    fromStatusId: { type: Schema.Types.ObjectId, default: null },
    toStatusId: { type: Schema.Types.ObjectId, required: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    changedAt: { type: Date, required: true, default: () => new Date() },
  },
  { timestamps: false },
);

// query ประวัติของ issue เรียงเวลา + สรุปตาม project สำหรับ report
statusHistorySchema.index({ issueId: 1, changedAt: 1 });
statusHistorySchema.index({ projectId: 1, changedAt: 1 });

export const StatusHistory: Model<IStatusHistory> =
  (mongoose.models.StatusHistory as Model<IStatusHistory>) ??
  mongoose.model<IStatusHistory>("StatusHistory", statusHistorySchema);

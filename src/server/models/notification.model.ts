import mongoose, { Schema, type Model, type Types } from "mongoose";

/**
 * notification — แจ้งเตือนในแอป (FR-015 / T5.4 ส่วน in-app).
 * ส่งอีเมล (Resend) + BullMQ worker เลื่อนไว้ (ต้องมี external key).
 * fan-out ไปยัง watcher / ผู้ถูก mention เมื่อมี comment / เปลี่ยน status / มอบหมาย.
 */
export const NOTIFICATION_TYPES = [
  "mention",
  "comment",
  "transition",
  "assigned",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface INotification {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  issueId: Types.ObjectId;
  projectId: Types.ObjectId;
  actorId: Types.ObjectId;
  type: NotificationType;
  /** ข้อความสั้นพร้อมแสดง (denormalize actor/issue ไว้เลย) */
  message: string;
  /** deep-link เช่น /projects/KAN/issues/KAN-1 */
  link: string;
  read: boolean;
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    issueId: { type: Schema.Types.ObjectId, ref: "Issue", required: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    message: { type: String, required: true },
    link: { type: String, required: true },
    read: { type: Boolean, default: false },
    createdAt: { type: Date, required: true, default: () => new Date() },
  },
  { timestamps: false },
);

// query หลัก: กล่องของ user เรียงใหม่สุดก่อน + นับ unread
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, read: 1 });

export const Notification: Model<INotification> =
  (mongoose.models.Notification as Model<INotification>) ??
  mongoose.model<INotification>("Notification", notificationSchema);

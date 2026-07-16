import mongoose, { Schema, type Model, type Types } from "mongoose";

/**
 * comment — ความคิดเห็นใต้ issue (FR-014 / US-009 / T5.1).
 * body เก็บเป็น plain text ก่อน (TipTap JSON เลื่อนไป T5.2).
 * mentions = userId ที่ถูก @ (ต้องเป็นสมาชิกโปรเจกต์) — ใช้ต่อยอด notification (T5.4).
 */
export interface IComment {
  _id: Types.ObjectId;
  issueId: Types.ObjectId;
  projectId: Types.ObjectId;
  authorId: Types.ObjectId;
  body: string;
  mentions: Types.ObjectId[];
  editedAt?: Date | null;
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const commentSchema = new Schema<IComment>(
  {
    issueId: { type: Schema.Types.ObjectId, ref: "Issue", required: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, trim: true, maxlength: 5000 },
    mentions: { type: [Schema.Types.ObjectId], ref: "User", default: [] },
    editedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

commentSchema.index({ issueId: 1, createdAt: 1 });

export const Comment: Model<IComment> =
  (mongoose.models.Comment as Model<IComment>) ??
  mongoose.model<IComment>("Comment", commentSchema);

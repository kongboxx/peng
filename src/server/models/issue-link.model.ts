import mongoose, { Schema, type Model, type Types } from "mongoose";

import { LINK_TYPE_KEYS, type LinkType } from "@/lib/constants";

/**
 * issue-link — ความสัมพันธ์ระหว่างงาน 2 งาน (blocks/relates/duplicates).
 * เก็บทิศทางเดียว (source→target); ฝั่ง target แสดง label แบบ inward.
 * แยก collection ออกจาก issue (เหมือน watchers) → ไม่ชน optimistic lock ของ issue.
 */
export interface IIssueLink {
  _id: Types.ObjectId;
  projectId: Types.ObjectId;
  sourceId: Types.ObjectId;
  targetId: Types.ObjectId;
  type: LinkType;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const issueLinkSchema = new Schema<IIssueLink>(
  {
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    sourceId: { type: Schema.Types.ObjectId, ref: "Issue", required: true },
    targetId: { type: Schema.Types.ObjectId, ref: "Issue", required: true },
    type: { type: String, enum: LINK_TYPE_KEYS, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

// กันลิงก์ซ้ำ (source+target+type เดียวกัน) + ช่วย query ทั้งสองทิศ
issueLinkSchema.index({ sourceId: 1, targetId: 1, type: 1 }, { unique: true });
issueLinkSchema.index({ targetId: 1 });

export const IssueLink: Model<IIssueLink> =
  (mongoose.models.IssueLink as Model<IIssueLink>) ??
  mongoose.model<IIssueLink>("IssueLink", issueLinkSchema);

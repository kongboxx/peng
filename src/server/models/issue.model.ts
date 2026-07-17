import mongoose, { Schema, type Model, type Types } from "mongoose";

import {
  PRIORITIES,
  STATUS_CATEGORIES,
  DEFAULT_PRIORITY,
  SUMMARY_MAX,
  type Priority,
  type StatusCategory,
} from "@/lib/constants";

/**
 * issue — เอกสารหลัก (architecture §5.2).
 * statusCategory denormalize จาก workflow เพื่อ query board/report เร็ว.
 * version = optimistic lock (BR-011). description เก็บ string ก่อน (TipTap JSON เฟส M5).
 */
export interface IIssue {
  _id: Types.ObjectId;
  projectId: Types.ObjectId;
  key: string;
  typeId: Types.ObjectId;
  summary: string;
  description?: string;
  statusId: Types.ObjectId;
  statusCategory: StatusCategory;
  resolution?: string | null;
  resolvedAt?: Date | null;
  priority: Priority;
  assigneeId?: Types.ObjectId | null;
  reporterId: Types.ObjectId;
  parentId?: Types.ObjectId | null;
  sprintId?: Types.ObjectId | null;
  storyPoints?: number | null;
  rank?: string;
  labels: string[];
  componentIds: Types.ObjectId[];
  watchers: Types.ObjectId[];
  version: number;
  startDate?: Date | null;
  dueDate?: Date | null;
  customFields?: Record<string, unknown>;
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const issueSchema = new Schema<IIssue>(
  {
    projectId: {
      type: Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },
    key: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    typeId: { type: Schema.Types.ObjectId, required: true },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: SUMMARY_MAX,
    },
    description: { type: String },
    statusId: { type: Schema.Types.ObjectId, required: true },
    statusCategory: { type: String, enum: STATUS_CATEGORIES, required: true },
    resolution: { type: String, default: null },
    resolvedAt: { type: Date, default: null },
    priority: { type: String, enum: PRIORITIES, default: DEFAULT_PRIORITY },
    assigneeId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reporterId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    parentId: { type: Schema.Types.ObjectId, ref: "Issue", default: null },
    sprintId: { type: Schema.Types.ObjectId, ref: "Sprint", default: null },
    storyPoints: { type: Number, min: 0, default: null },
    rank: { type: String },
    labels: { type: [String], default: [] },
    componentIds: { type: [Schema.Types.ObjectId], default: [] },
    watchers: { type: [Schema.Types.ObjectId], default: [] },
    version: { type: Number, default: 0 },
    startDate: { type: Date, default: null },
    dueDate: { type: Date, default: null },
    customFields: { type: Schema.Types.Mixed, default: {} },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// indexes (architecture §5.2)
issueSchema.index({ projectId: 1, statusId: 1 }); // board
issueSchema.index({ sprintId: 1 }); // sprint / backlog
issueSchema.index({ projectId: 1, rank: 1 }); // ลำดับ backlog
issueSchema.index({ assigneeId: 1 });
issueSchema.index({ parentId: 1 });
issueSchema.index({ summary: "text", description: "text" }); // search

export const Issue: Model<IIssue> =
  (mongoose.models.Issue as Model<IIssue>) ??
  mongoose.model<IIssue>("Issue", issueSchema);

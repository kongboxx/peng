import mongoose, { Schema, type Model, type Types } from "mongoose";

/**
 * ตัวกรองที่ผู้ใช้บันทึกไว้ (saved filter สไตล์ Jira) — ส่วนตัวต่อคนต่อโปรเจกต์.
 * เก็บชุดเงื่อนไขของบอร์ด (ข้อความ + ผู้รับผิดชอบ/ประเภท/ป้าย/ความสำคัญ) เพื่อกดใช้ซ้ำ.
 */
export interface ISavedFilterCriteria {
  text: string;
  assignee: string[];
  type: string[];
  label: string[];
  priority: string[];
}

export interface ISavedFilter {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  projectId: Types.ObjectId;
  name: string;
  criteria: ISavedFilterCriteria;
  createdAt: Date;
  updatedAt: Date;
}

const criteriaSchema = new Schema<ISavedFilterCriteria>(
  {
    text: { type: String, default: "" },
    assignee: { type: [String], default: [] },
    type: { type: [String], default: [] },
    label: { type: [String], default: [] },
    priority: { type: [String], default: [] },
  },
  { _id: false },
);

const savedFilterSchema = new Schema<ISavedFilter>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    name: { type: String, required: true, trim: true },
    criteria: { type: criteriaSchema, required: true },
  },
  { timestamps: true },
);

// list ตัวกรองของผู้ใช้ในโปรเจกต์ + กันชื่อซ้ำต่อคนต่อโปรเจกต์ (→ 409)
savedFilterSchema.index({ userId: 1, projectId: 1, name: 1 }, { unique: true });

export const SavedFilter: Model<ISavedFilter> =
  (mongoose.models.SavedFilter as Model<ISavedFilter>) ??
  mongoose.model<ISavedFilter>("SavedFilter", savedFilterSchema);

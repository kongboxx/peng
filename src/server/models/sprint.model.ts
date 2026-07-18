import mongoose, { Schema, type Model, type Types } from "mongoose";

/**
 * sprint (FR-008 / US-004,005). MVP = Scrum board จำกัด active = 1 ต่อ board (BR-004).
 * state: FUTURE (ยังไม่เริ่ม) → ACTIVE (กำลังทำ) → CLOSED (ปิดแล้ว).
 */
export const SPRINT_STATES = ["FUTURE", "ACTIVE", "CLOSED"] as const;
export type SprintState = (typeof SPRINT_STATES)[number];

export interface ISprint {
  _id: Types.ObjectId;
  projectId: Types.ObjectId;
  boardId: Types.ObjectId;
  name: string;
  goal?: string | null;
  state: SprintState;
  startDate?: Date | null;
  endDate?: Date | null;
  completedAt?: Date | null;
  /** snapshot ตอนปิด sprint (BR-009) — เก็บผลรวม points ไว้ทำ velocity/report */
  committedPoints?: number | null;
  completedPoints?: number | null;
  createdAt: Date;
  updatedAt: Date;
}

const sprintSchema = new Schema<ISprint>(
  {
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    boardId: { type: Schema.Types.ObjectId, ref: "Board", required: true },
    name: { type: String, required: true, trim: true },
    goal: { type: String, default: null },
    state: { type: String, enum: SPRINT_STATES, default: "FUTURE" },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    committedPoints: { type: Number, default: null },
    completedPoints: { type: Number, default: null },
  },
  { timestamps: true },
);

// query sprint ของ board ตามสถานะ (เช็ค active = 1 ต่อ board — BR-004)
sprintSchema.index({ boardId: 1, state: 1 });
sprintSchema.index({ projectId: 1, state: 1 });
// BR-004 ระดับ DB: 1 board มี sprint ACTIVE ได้ทีละ 1 — กันเคสกดเริ่มพร้อมกัน 2 ครั้ง
sprintSchema.index(
  { boardId: 1 },
  { unique: true, partialFilterExpression: { state: "ACTIVE" } },
);

export const Sprint: Model<ISprint> =
  (mongoose.models.Sprint as Model<ISprint>) ??
  mongoose.model<ISprint>("Sprint", sprintSchema);

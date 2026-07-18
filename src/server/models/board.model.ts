import mongoose, { Schema, type Model, type Types } from "mongoose";

/**
 * board — Kanban board ต่อ project (MVP: 1 project = 1 board default).
 * column แต่ละอัน map ไป 1+ status (statusIds) เพื่อจัดกลุ่มบนบอร์ด (FR-006).
 */
export interface IBoardColumn {
  _id: Types.ObjectId;
  name: string;
  statusIds: Types.ObjectId[];
  order: number;
  wipLimit?: number;
}

export interface IBoard {
  _id: Types.ObjectId;
  projectId: Types.ObjectId;
  name: string;
  type: "kanban" | "scrum";
  columns: IBoardColumn[];
  createdAt: Date;
  updatedAt: Date;
}

const boardColumnSchema = new Schema<IBoardColumn>({
  name: { type: String, required: true, trim: true },
  statusIds: { type: [Schema.Types.ObjectId], default: [] },
  order: { type: Number, required: true },
  wipLimit: { type: Number },
});

const boardSchema = new Schema<IBoard>(
  {
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    name: { type: String, required: true, trim: true, default: "Board" },
    type: { type: String, enum: ["kanban", "scrum"], default: "kanban" },
    columns: { type: [boardColumnSchema], default: [] },
  },
  { timestamps: true },
);

// MVP: 1 board ต่อ project — กันซ้ำ
boardSchema.index({ projectId: 1 }, { unique: true });

export const Board: Model<IBoard> =
  (mongoose.models.Board as Model<IBoard>) ??
  mongoose.model<IBoard>("Board", boardSchema);

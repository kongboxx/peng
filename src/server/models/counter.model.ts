import mongoose, { Schema, type Model } from "mongoose";

/**
 * counters — ออก issue key แบบ atomic (architecture §5.3, BR-001).
 * _id = projectKey (string), seq = running number.
 * ห้าม embed seq ไว้ใน project เพราะต้อง $inc แบบ atomic กัน key ชนตอน concurrent.
 */
export interface ICounter {
  _id: string;
  seq: number;
}

const counterSchema = new Schema<ICounter>(
  {
    _id: { type: String, required: true },
    seq: { type: Number, required: true, default: 0 },
  },
  { versionKey: false },
);

export const Counter: Model<ICounter> =
  (mongoose.models.Counter as Model<ICounter>) ??
  mongoose.model<ICounter>("Counter", counterSchema);

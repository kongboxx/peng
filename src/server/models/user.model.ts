import mongoose, { Schema, type Model, type Types } from "mongoose";

/**
 * user — แชร์ collection "users" กับ @auth/mongodb-adapter (architecture §5.2).
 * - credentials user: register เองใส่ passwordHash
 * - OAuth user (Google): adapter สร้างผ่าน MongoClient (ไม่ผ่าน Mongoose)
 *
 * passwordHash ตั้ง `select: false` → ไม่หลุดออกจาก query ปกติ;
 * ตอน authenticate ต้อง `.select("+passwordHash")` เอง.
 */
export interface IUser {
  _id: Types.ObjectId;
  name?: string;
  email: string;
  emailVerified?: Date | null;
  image?: string;
  passwordHash?: string;
  isActive: boolean;
  defaultOrgId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    emailVerified: { type: Date, default: null },
    image: { type: String },
    passwordHash: { type: String, select: false },
    isActive: { type: Boolean, default: true },
    defaultOrgId: { type: Schema.Types.ObjectId, ref: "Organization" },
  },
  { timestamps: true },
);

export const User: Model<IUser> =
  (mongoose.models.User as Model<IUser>) ??
  mongoose.model<IUser>("User", userSchema);

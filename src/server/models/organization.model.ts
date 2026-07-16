import mongoose, { Schema, type Model, type Types } from "mongoose";

/**
 * organization — MVP เป็น single organization (ดู architecture §5.2).
 * ยังเก็บไว้เพื่อให้ทุก entity อ้าง orgId ได้ เผื่อทำ multi-tenant ภายหลัง.
 */
export interface IOrganization {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  ownerId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const organizationSchema = new Schema<IOrganization>(
  {
    name: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

export const Organization: Model<IOrganization> =
  (mongoose.models.Organization as Model<IOrganization>) ??
  mongoose.model<IOrganization>("Organization", organizationSchema);

import { connectDB } from "@/server/db/connect";
import { User } from "@/server/models";
import { errors } from "@/server/errors/AppError";
import {
  updateProfileSchema,
  type UpdateProfileInput,
} from "@/server/validation/profile.schema";

export interface UserProfile {
  name: string;
  email: string;
  image: string | null;
}

/** โปรไฟล์ของผู้ใช้ที่ล็อกอิน — ใช้แสดงบนหน้า /profile และ header */
export async function getUserProfile(userId: string): Promise<UserProfile> {
  await connectDB();
  const user = await User.findById(userId).select("name email image").lean();
  if (!user) throw errors.notFound("ไม่พบบัญชีผู้ใช้");
  return {
    name: user.name ?? "",
    email: user.email,
    image: user.image ?? null,
  };
}

/**
 * แก้ไขโปรไฟล์ตัวเอง — ชื่อที่แสดง + รูป.
 * image === "" → ลบรูป ($unset); undefined → ไม่แตะ; อื่น ๆ → ตั้งค่าใหม่.
 */
export async function updateProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<UserProfile> {
  const { name, image } = updateProfileSchema.parse(input);
  await connectDB();

  const update =
    image === ""
      ? { $set: { name }, $unset: { image: 1 } }
      : { $set: image !== undefined ? { name, image } : { name } };

  const user = await User.findByIdAndUpdate(userId, update, { new: true })
    .select("name email image")
    .lean();
  if (!user) throw errors.notFound("ไม่พบบัญชีผู้ใช้");

  return {
    name: user.name ?? "",
    email: user.email,
    image: user.image ?? null,
  };
}

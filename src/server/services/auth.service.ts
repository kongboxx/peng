import bcrypt from "bcryptjs";

import { connectDB } from "@/server/db/connect";
import { User, Organization, type IUser } from "@/server/models";
import { errors } from "@/server/errors/AppError";
import {
  registerSchema,
  type RegisterInput,
} from "@/server/validation/auth.schema";

const BCRYPT_COST = 12;
const DEFAULT_ORG_SLUG = "default";

/**
 * MVP = single organization: ทุก user ใหม่สังกัด org เดียวกัน (slug "default").
 * สร้างครั้งแรกโดยผู้สมัครคนแรก (เป็น owner) — ครั้งถัดไปใช้ org เดิม.
 * ownerId ต้องอ้าง user ที่มีอยู่ → เรียกหลังสร้าง user แล้ว.
 */
async function getOrCreateDefaultOrg(firstUserId: IUser["_id"]) {
  const existing = await Organization.findOne({ slug: DEFAULT_ORG_SLUG });
  if (existing) return existing;

  try {
    return await Organization.create({
      name: "องค์กรของฉัน",
      slug: DEFAULT_ORG_SLUG,
      ownerId: firstUserId,
    });
  } catch (err) {
    // race: อีก request สร้าง org พร้อมกัน (unique slug) → ใช้ตัวที่มี
    const raced = await Organization.findOne({ slug: DEFAULT_ORG_SLUG });
    if (raced) return raced;
    throw err;
  }
}

/**
 * ผูก user เข้าองค์กร default ถ้ายังไม่มี — idempotent, เรียกซ้ำปลอดภัย.
 * เรียกจาก registerUser (password) และ NextAuth events.createUser (OAuth)
 * เพื่อให้ทุกช่องทางล็อกอินได้ defaultOrgId เหมือนกัน.
 */
export async function ensureUserOrg(userId: string): Promise<void> {
  await connectDB();
  const user = await User.findById(userId);
  if (!user) throw errors.notFound("ไม่พบผู้ใช้");
  if (user.defaultOrgId) return;
  const org = await getOrCreateDefaultOrg(user._id);
  user.defaultOrgId = org._id;
  await user.save();
}

export interface RegisteredUser {
  id: string;
  email: string;
  name?: string;
}

export async function registerUser(
  input: RegisterInput,
): Promise<RegisteredUser> {
  // throws ZodError → normalizeError map เป็น 400 VALIDATION_ERROR
  const data = registerSchema.parse(input);

  await connectDB();

  const existing = await User.findOne({ email: data.email }).lean();
  if (existing) {
    throw errors.conflict("อีเมลนี้ถูกใช้แล้ว");
  }

  const passwordHash = await bcrypt.hash(data.password, BCRYPT_COST);

  let user;
  try {
    user = await User.create({
      name: data.name,
      email: data.email,
      passwordHash,
      isActive: true,
    });
  } catch (err) {
    // unique index กันอีเมลซ้ำอีกชั้น (กัน race หลังเช็ค findOne)
    if ((err as { code?: number }).code === 11000) {
      throw errors.conflict("อีเมลนี้ถูกใช้แล้ว");
    }
    throw err;
  }

  await ensureUserOrg(user._id.toString());

  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
  };
}

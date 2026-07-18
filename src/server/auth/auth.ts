import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { MongoDBAdapter } from "@auth/mongodb-adapter";
import bcrypt from "bcryptjs";

import authConfig from "./auth.config";
import clientPromise from "@/server/db/mongoClient";
import { connectDB } from "@/server/db/connect";
import { User } from "@/server/models";
import { loginSchema } from "@/server/validation/auth.schema";
import { ensureUserOrg } from "@/server/services/auth.service";
import { claimPendingInvitations } from "@/server/services/invitation.service";

/**
 * NextAuth instance หลัก — ประกอบ adapter (สำหรับ OAuth account linking)
 * + Credentials provider (email/password ผ่าน bcrypt, query DB).
 * session=jwt บังคับ เพราะ Credentials ใช้ database session ไม่ได้.
 */
export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  ...authConfig,
  adapter: MongoDBAdapter(clientPromise, {
    databaseName: process.env.MONGODB_DB ?? "peng",
  }),
  providers: [
    ...authConfig.providers,
    Credentials({
      credentials: {
        email: { label: "อีเมล", type: "email" },
        password: { label: "รหัสผ่าน", type: "password" },
      },
      async authorize(raw) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;

        await connectDB();
        const user = await User.findOne({ email }).select("+passwordHash");
        if (!user || !user.passwordHash || !user.isActive) return null;

        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) return null;

        return {
          id: user._id.toString(),
          email: user.email,
          name: user.name,
          image: user.image,
          orgId: user.defaultOrgId?.toString(),
        };
      },
    }),
  ],
  events: {
    // OAuth: adapter สร้าง user ใหม่ → ผูกองค์กร default (ensureUserOrg throw
    // ถ้าไม่พบ user แต่ต้อง catch ไว้เสมอ ห้ามให้หลุดออกไปบล็อกการล็อกอินจริง)
    async createUser({ user }) {
      if (!user.id) return;
      try {
        await ensureUserOrg(user.id);
      } catch (err) {
        console.error("[events.createUser] ensureUserOrg failed", err);
      }
    },
    // ทุกครั้งที่ล็อกอินสำเร็จ → claim คำเชิญที่อีเมลตรง
    // claimPendingInvitations ไม่ throw อยู่แล้ว (คืน 0 เมื่อพลาด) แต่ยัง catch
    // ซ้ำไว้กันเหตุการณ์ที่ไม่คาดคิด เพื่อรักษาข้อกำหนดห้ามบล็อกการล็อกอิน
    async signIn({ user }) {
      if (!user.id || !user.email) return;
      try {
        await claimPendingInvitations(user.id, user.email);
      } catch (err) {
        console.error("[events.signIn] claimPendingInvitations failed", err);
      }
    },
  },
});

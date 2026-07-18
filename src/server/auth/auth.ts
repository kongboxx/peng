import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { MongoDBAdapter } from "@auth/mongodb-adapter";
import bcrypt from "bcryptjs";
import { Types } from "mongoose";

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
  callbacks: {
    ...authConfig.callbacks,
    // ครอบ jwt callback ของ authConfig อีกชั้น (แทนที่จะแก้ใน auth.config.ts
    // ตรง ๆ) เพราะไฟล์นั้นตั้งใจให้ไม่พึ่ง DB (ใช้ใน proxy.ts ได้ตรง ๆ) — ส่วน
    // fallback ที่ต้องอ่าน DB มาไว้ที่นี่แทน ที่มี connectDB/User อยู่แล้ว
    async jwt(params) {
      const token = (await authConfig.callbacks?.jwt?.(params)) ?? params.token;
      // เคสที่เหลือหลัง fallback ใน auth.config.ts (orgId จาก Credentials,
      // defaultOrgId จาก user document ที่ adapter ส่งมา): เฉพาะการล็อกอิน OAuth
      // "ครั้งแรกสุด" ของผู้ใช้คนนั้นเท่านั้นที่ยังไม่มี orgId ติด token —
      // เพราะ user object ที่ jwt callback ได้รับเป็น object เดียวกับที่
      // adapter.createUser() คืนมา (ยืนยันจากซอร์ส @auth/core:
      // lib/actions/callback/handle-login.ts) ซึ่งไม่ถูก re-fetch จาก DB อีกครั้ง
      // แม้ events.createUser (ที่เรียก ensureUserOrg เขียน defaultOrgId ลง DB
      // จริง) จะ await จนเสร็จก่อน jwt callback แล้วก็ตาม — ต้องอ่าน DB สดตรงนี้
      // ผู้ใช้คนเดียวกันถึงจะได้ orgId ตั้งแต่ session แรกโดยไม่ต้องล็อกอินซ้ำ
      if (params.user?.id && !token.orgId) {
        try {
          await connectDB();
          const dbUser = await User.findById(params.user.id)
            .select("defaultOrgId")
            .lean<{ defaultOrgId?: Types.ObjectId }>();
          if (dbUser?.defaultOrgId) {
            token.orgId = dbUser.defaultOrgId.toString();
          }
        } catch (err) {
          console.error(
            "[callbacks.jwt] อ่าน defaultOrgId จาก DB ล้มเหลว",
            err,
          );
        }
      }
      return token;
    },
  },
  events: {
    // OAuth: adapter สร้าง user ใหม่ → ผูกองค์กร default (ensureUserOrg throw
    // ถ้าไม่พบ user แต่ต้อง catch ไว้เสมอ ห้ามให้หลุดออกไปบล็อกการล็อกอินจริง)
    async createUser({ user }) {
      if (!user.id) {
        console.warn("[events.createUser] user ไม่มี id — ข้าม ensureUserOrg");
        return;
      }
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
      if (!user.id || !user.email) {
        console.warn(
          "[events.signIn] user ไม่มี id/email — ข้าม claimPendingInvitations",
        );
        return;
      }
      try {
        await claimPendingInvitations(user.id, user.email);
      } catch (err) {
        console.error("[events.signIn] claimPendingInvitations failed", err);
      }
    },
  },
});

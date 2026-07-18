import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";

/**
 * config ที่ไม่พึ่ง DB/adapter — ใช้ใน proxy.ts (guard เบา ๆ) ได้.
 * Credentials provider (ที่ query DB + bcrypt) อยู่ใน auth.ts.
 *
 * ใส่ Google เฉพาะเมื่อมี env — ยังไม่ตั้งค่า Google ก็ล็อกอินด้วย
 * email/password ได้ (ดู .env.example).
 */
const googleConfigured = Boolean(
  process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
);

export default {
  providers: googleConfigured
    ? [
        Google({
          clientId: process.env.AUTH_GOOGLE_ID,
          clientSecret: process.env.AUTH_GOOGLE_SECRET,
        }),
      ]
    : [],
  pages: {
    signIn: "/login",
  },
  session: { strategy: "jwt" },
  callbacks: {
    jwt({ token, user, trigger, session }) {
      // ครั้งแรกตอน sign-in: user มีค่า → ใส่ id/orgId ลง token
      if (user) {
        token.id = user.id as string;
        // orgId: field ที่ Credentials provider.authorize() สร้างขึ้นเองเท่านั้น
        // (ดู auth.ts) ผู้ใช้ Google/OAuth ไม่มี field นี้ — adapter ส่ง user
        // document ทั้งก้อนผ่านมาแทน ซึ่งมี defaultOrgId (ObjectId) อยู่แล้วตั้งแต่
        // ล็อกอินครั้งที่ 2 เป็นต้นไป (ensureUserOrg เขียนไว้ตั้งแต่ครั้งแรก) —
        // ให้ fallback มาใช้ค่านี้ก่อน ถูกกว่าอ่าน DB ซ้ำ ส่วนล็อกอิน OAuth ครั้ง
        // แรกสุด (ที่ user object ยังไม่มี defaultOrgId ติดมาเลย) auth.ts จะ
        // ครอบ callback นี้อีกชั้นเพื่ออ่านจาก DB สด ๆ ต่อ (ดูคอมเมนต์ที่นั่น)
        const orgId = (user as { orgId?: string }).orgId;
        const defaultOrgId = (user as { defaultOrgId?: unknown }).defaultOrgId;
        if (orgId) {
          token.orgId = orgId;
        } else if (defaultOrgId) {
          token.orgId = String(defaultOrgId);
        }
      }
      // แก้โปรไฟล์ (unstable_update) → sync ชื่อ/รูปเข้า token
      if (trigger === "update" && session) {
        const u = (session as { user?: { name?: unknown; image?: unknown } })
          .user;
        if (typeof u?.name === "string") token.name = u.name;
        if (typeof u?.image === "string") token.picture = u.image;
        else if (u?.image === null) token.picture = null;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.orgId = token.orgId;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;

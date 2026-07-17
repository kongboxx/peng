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
        const orgId = (user as { orgId?: string }).orgId;
        if (orgId) token.orgId = orgId;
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

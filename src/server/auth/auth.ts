import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { MongoDBAdapter } from "@auth/mongodb-adapter";
import bcrypt from "bcryptjs";

import authConfig from "./auth.config";
import clientPromise from "@/server/db/mongoClient";
import { connectDB } from "@/server/db/connect";
import { User } from "@/server/models";
import { loginSchema } from "@/server/validation/auth.schema";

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
});

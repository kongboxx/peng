import { type DefaultSession } from "next-auth";

/**
 * ขยาย type ของ session/user/JWT ให้มี id + orgId
 * (ตั้งใน callbacks ของ auth.config.ts)
 */
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      orgId?: string;
    } & DefaultSession["user"];
  }

  interface User {
    orgId?: string;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id: string;
    orgId?: string;
  }
}

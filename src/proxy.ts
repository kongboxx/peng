import NextAuth from "next-auth";
import { NextResponse } from "next/server";

import authConfig from "@/server/auth/auth.config";
import {
  checkRateLimit,
  clientIp,
  RATE_LIMITS,
} from "@/server/security/rate-limit";
import { isSafeRedirectPath } from "@/lib/safe-redirect";

/**
 * Route guard (เดิม middleware.ts). Next 16: proxy รันบน nodejs runtime.
 * ใช้ auth.config (adapter-free) อ่าน JWT จาก cookie เพื่อกันคนไม่ล็อกอิน —
 * การเช็คสิทธิ์ละเอียด (per-project role) ทำที่ service layer ไม่ใช่ที่นี่.
 */
const { auth } = NextAuth(authConfig);

const PUBLIC_PATHS = new Set(["/"]);
// prefix ที่เปิดสาธารณะ — /invite/<token> ต้องเข้าได้แม้ยังไม่ล็อกอิน เพราะ
// token ในลิงก์เองคือด่านตรวจสิทธิ์อยู่แล้ว (ดู getInvitationLanding)
const PUBLIC_PATH_PREFIXES = ["/invite/"];
// หน้า login/register เดิมถูกแทนด้วย modal บนหน้าแรก (?auth=login|register)
const LOGIN_URL = "/?auth=login";
// map path เดิม (bookmark/ลิงก์เก่า) → modal ที่เทียบเท่า
const AUTH_SHIM: Record<string, string> = {
  "/login": "/?auth=login",
  "/register": "/?auth=register",
};

function isPublicPath(path: string): boolean {
  return (
    PUBLIC_PATHS.has(path) ||
    PUBLIC_PATH_PREFIXES.some((prefix) => path.startsWith(prefix))
  );
}

export default auth((req) => {
  const { nextUrl } = req;
  const path = nextUrl.pathname;
  const isLoggedIn = Boolean(req.auth);

  // rate limit ความพยายามล็อกอิน (กัน brute-force, T6.2) — ต่อ IP
  if (req.method === "POST" && path === "/api/auth/callback/credentials") {
    const ip = clientIp(req.headers);
    const rl = checkRateLimit(
      `login:${ip}`,
      RATE_LIMITS.login.limit,
      RATE_LIMITS.login.windowMs,
    );
    if (!rl.ok) {
      return NextResponse.json(
        {
          error: {
            code: "RATE_LIMITED",
            message: "พยายามเข้าสู่ระบบบ่อยเกินไป กรุณาลองใหม่ภายหลัง",
          },
        },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
      );
    }
  }

  // Auth.js endpoints ต้องผ่านเสมอ (เผื่อ matcher ไม่กันไว้)
  if (path.startsWith("/api/auth")) return NextResponse.next();

  const isApi = path.startsWith("/api");

  if (isLoggedIn) {
    // ล็อกอินแล้วยังเปิดหน้า login/register → เด้งเข้าแอป
    if (path === "/login" || path === "/register") {
      return NextResponse.redirect(new URL("/dashboard", nextUrl));
    }
    return NextResponse.next();
  }

  // ยังไม่ล็อกอิน
  if (isApi) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "กรุณาเข้าสู่ระบบ" } },
      { status: 401 },
    );
  }

  // /login, /register เดิม (bookmark/ลิงก์เก่า) → เปิด modal บนหน้าแรกแทน
  if (AUTH_SHIM[path]) {
    return NextResponse.redirect(new URL(AUTH_SHIM[path], nextUrl));
  }

  if (!isPublicPath(path)) {
    const loginUrl = new URL(LOGIN_URL, nextUrl);
    // เก็บปลายทางเดิมไว้ใน ?next= เพื่อเด้งกลับมาที่นี่หลังล็อกอินสำเร็จ —
    // path+search มาจาก URL ของ request เองเสมอ (ไม่ใช่ query ที่ผู้ใช้แทรกค่า
    // มาได้) แต่ validate ผ่าน isSafeRedirectPath อีกชั้นเพื่อความรัดกุม
    const target = `${path}${nextUrl.search}`;
    if (isSafeRedirectPath(target)) {
      loginUrl.searchParams.set("next", target);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    // รันทุก path ยกเว้น: Auth.js endpoints, ไฟล์ static/image, และไฟล์ที่มีนามสกุล
    "/((?!api/auth|_next/static|_next/image|favicon.ico|.*\\..*).*)",
    // ยกเว้นข้างบนกัน /api/auth ทั้งหมด — เปิดเฉพาะ credentials callback ไว้ทำ rate limit
    "/api/auth/callback/credentials",
  ],
};

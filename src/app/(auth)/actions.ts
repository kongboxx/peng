"use server";

import { AuthError } from "next-auth";
import { z } from "zod";

import { signIn, signOut } from "@/server/auth/auth";
import { registerUser } from "@/server/services/auth.service";
import { isAppError } from "@/server/errors/AppError";
import { loginSchema, registerSchema } from "@/server/validation/auth.schema";
import { safeRedirectTarget } from "@/lib/safe-redirect";
import type { AuthFormState } from "./state";

function fieldErrorsFromZod(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.map(String).join(".") || "form";
    out[key] ??= issue.message;
  }
  return out;
}

export async function registerAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  try {
    await registerUser(parsed.data);
  } catch (err) {
    if (isAppError(err)) {
      return {
        error: err.message,
        fieldErrors: err.field ? { [err.field]: err.message } : undefined,
      };
    }
    console.error("[registerAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง" };
  }

  // สมัครสำเร็จ → auto sign-in (redirect throws NEXT_REDIRECT ให้ propagate)
  // redirectTo: กลับไปปลายทางเดิม (เช่น /invite/<token>) ถ้ามีและปลอดภัย
  // (validate ผ่าน safeRedirectTarget กัน open-redirect) ไม่งั้นตกไป /dashboard
  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: safeRedirectTarget(formData.get("next")),
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return {
        error: "สมัครสำเร็จ แต่เข้าสู่ระบบอัตโนมัติไม่สำเร็จ กรุณาล็อกอิน",
      };
    }
    throw err;
  }

  return {};
}

export async function loginAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: safeRedirectTarget(formData.get("next")),
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return { error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" };
    }
    throw err;
  }

  return {};
}

export async function loginWithGoogle(formData: FormData) {
  await signIn("google", {
    redirectTo: safeRedirectTarget(formData.get("next")),
  });
}

export async function logoutAction() {
  await signOut({ redirectTo: "/" });
}

"use client";

import { useActionState } from "react";
import Link from "next/link";

import { loginAction, loginWithGoogle } from "@/app/(auth)/actions";
import type { AuthFormState } from "@/app/(auth)/state";

const initialState: AuthFormState = {};

export function LoginForm({
  googleEnabled,
  next,
}: {
  googleEnabled: boolean;
  next?: string;
}) {
  const [state, formAction, pending] = useActionState(
    loginAction,
    initialState,
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1 text-center">
        <h1 className="text-2xl font-semibold">เข้าสู่ระบบ</h1>
        <p className="text-sm text-foreground/60">แพลนเอง (Peng)</p>
      </div>

      {state.error && (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {state.error}
        </p>
      )}

      <form action={formAction} className="flex flex-col gap-4" noValidate>
        {next && <input type="hidden" name="next" value={next} />}
        <label className="flex flex-col gap-1 text-sm">
          <span>อีเมล</span>
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            className="rounded-md border border-foreground/20 bg-transparent px-3 py-2 outline-none focus:border-foreground/50"
          />
          {state.fieldErrors?.email && (
            <span className="text-xs text-red-600">
              {state.fieldErrors.email}
            </span>
          )}
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span>รหัสผ่าน</span>
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="rounded-md border border-foreground/20 bg-transparent px-3 py-2 outline-none focus:border-foreground/50"
          />
          {state.fieldErrors?.password && (
            <span className="text-xs text-red-600">
              {state.fieldErrors.password}
            </span>
          )}
        </label>

        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-foreground px-3 py-2 font-medium text-background disabled:opacity-60"
        >
          {pending ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
        </button>
      </form>

      {googleEnabled && (
        <form action={loginWithGoogle}>
          {next && <input type="hidden" name="next" value={next} />}
          <button
            type="submit"
            className="w-full rounded-md border border-foreground/20 px-3 py-2 font-medium hover:bg-foreground/5"
          >
            เข้าสู่ระบบด้วย Google
          </button>
        </form>
      )}

      <p className="text-center text-sm text-foreground/60">
        ยังไม่มีบัญชี?{" "}
        <Link
          href={
            next
              ? `/?auth=register&next=${encodeURIComponent(next)}`
              : "/?auth=register"
          }
          className="underline"
        >
          สมัครสมาชิก
        </Link>
      </p>
    </div>
  );
}

import { LoginForm } from "@/components/auth/LoginForm";

export const metadata = { title: "เข้าสู่ระบบ · แพลนเอง" };

export default function LoginPage() {
  const googleEnabled = Boolean(
    process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
  );
  return <LoginForm googleEnabled={googleEnabled} />;
}

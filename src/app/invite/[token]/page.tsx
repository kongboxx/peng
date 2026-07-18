import Link from "next/link";

import { auth } from "@/server/auth/auth";
import { getInvitationLanding } from "@/server/services/invitation.service";
import { normalizeEmail } from "@/server/services/invitation-logic";
import { AcceptInviteButton } from "@/components/project/AcceptInviteButton";

interface Props {
  params: Promise<{ token: string }>;
}

export const metadata = { title: "คำเชิญเข้าร่วมโปรเจกต์ · แพลนเอง" };

/**
 * ปิดบังอีเมลบางส่วนสำหรับผู้เยี่ยมชมที่ยังไม่ล็อกอิน — token เป็นด่านเดียว
 * ของหน้านี้และถูกออกแบบให้คัดลอก/ส่งต่อกันได้ ผู้ถือลิงก์จึงไม่จำเป็นต้อง
 * เป็นผู้ถูกเชิญเสมอไป เก็บแค่ตัวอักษรแรกของ local part ไว้ให้เจ้าของอีเมล
 * ตัวจริงจำได้ ส่วนโดเมนคงไว้เต็ม ๆ เพื่อให้พอบอกบริบทได้
 */
function maskEmail(email: string): string {
  if (!email) return "";
  const at = email.indexOf("@");
  if (at === -1) return "***";
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length === 0) return `***@${domain}`;
  return `${local[0]}***@${domain}`;
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-background p-6 shadow-sm">
        {children}
      </div>
    </main>
  );
}

function InvalidCard() {
  return (
    <Card>
      <h1 className="text-lg font-semibold">คำเชิญนี้ใช้ไม่ได้แล้ว</h1>
      <p className="text-sm text-muted">
        ลิงก์อาจถูกยกเลิก ใช้ไปแล้ว หรือไม่ถูกต้อง
      </p>
      <Link href="/" className="text-sm text-accent hover:underline">
        กลับหน้าแรก
      </Link>
    </Card>
  );
}

export default async function InvitePage({ params }: Props) {
  const { token } = await params;
  const [invite, session] = await Promise.all([
    getInvitationLanding(token),
    auth(),
  ]);

  if (!invite) {
    return <InvalidCard />;
  }

  if (invite.state === "expired") {
    return (
      <Card>
        <h1 className="text-lg font-semibold">คำเชิญหมดอายุแล้ว</h1>
        <p className="text-sm text-muted">
          ขอให้ผู้ดูแลโปรเจกต์ {invite.projectName} ส่งคำเชิญใหม่
        </p>
        <Link href="/" className="text-sm text-accent hover:underline">
          กลับหน้าแรก
        </Link>
      </Card>
    );
  }

  const isLoggedIn = Boolean(session?.user?.id);
  const emailMatches =
    isLoggedIn && normalizeEmail(session?.user?.email ?? "") === invite.email;

  // state "invalid" เกิดได้สองแบบที่หน้าตาเหมือนกันจากมุมของ getInvitationLanding
  // (มันไม่รู้ userId เลยแยกไม่ออก): (1) คำเชิญถูกยกเลิก/ถูกคนอื่นใช้ไปแล้วจริง ๆ
  // หรือ (2) ผู้ใช้เพิ่งสมัครสมาชิกด้วยอีเมลที่ถูกเชิญ แล้ว NextAuth signIn event
  // (claimPendingInvitations) claim คำเชิญนี้ให้ล่วงหน้าไปแล้วก่อนเพจนี้จะโหลด —
  // กรณีนี้ผู้ใช้เพิ่งเข้าร่วมสำเร็จ ไม่ควรเห็น "ลิงก์ไม่ถูกต้อง" ทั้งที่เพิ่งสำเร็จ
  // จึงต้องให้ผู้ใช้ที่ล็อกอินแล้วและอีเมลตรงกับคำเชิญได้ "ลองเข้าร่วม" ต่อเสมอ:
  // ถ้าเป็นคำเชิญของเขาจริง acceptInvitation จะเจอ acceptedBy ตรงกับ userId แล้ว
  // คืนสำเร็จ + redirect ไปบอร์ดทันที ถ้าไม่ใช่ (ถูกยกเลิกจริง/คนอื่นใช้ไปจริง)
  // จะได้ error ภาษาไทยที่ถูกต้องจาก AcceptInviteButton แทนที่จะโดนตัดจบที่นี่
  if (invite.state === "invalid" && !(isLoggedIn && emailMatches)) {
    return <InvalidCard />;
  }

  const header = (
    <>
      <h1 className="text-lg font-semibold">คุณถูกเชิญเข้าโปรเจกต์</h1>
      <p className="text-sm">
        <strong>{invite.projectName}</strong> — บทบาท{" "}
        <span className="rounded bg-foreground/10 px-2 py-0.5 text-xs">
          {invite.role}
        </span>
      </p>
    </>
  );

  // ยังไม่ล็อกอิน
  if (!isLoggedIn) {
    return (
      <Card>
        {header}
        <p className="text-sm text-muted">
          เข้าสู่ระบบหรือสมัครด้วยอีเมล{" "}
          <strong>{maskEmail(invite.email)}</strong> เพื่อเข้าร่วม
          แล้วระบบจะเพิ่มคุณเข้าโปรเจกต์ให้อัตโนมัติ
        </p>
        <div className="flex gap-2">
          <Link
            href={`/?auth=login&next=${encodeURIComponent(`/invite/${token}`)}`}
            className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white"
          >
            เข้าสู่ระบบ
          </Link>
          <Link
            href={`/?auth=register&next=${encodeURIComponent(`/invite/${token}`)}`}
            className="rounded-md border border-border px-4 py-2 text-sm hover:bg-surface-hover"
          >
            สมัครสมาชิก
          </Link>
        </div>
      </Card>
    );
  }

  // ล็อกอินแล้ว แต่อีเมลไม่ตรง
  if (!emailMatches) {
    return (
      <Card>
        {header}
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          คำเชิญนี้สำหรับ <strong>{maskEmail(invite.email)}</strong>{" "}
          แต่คุณล็อกอินเป็น <strong>{session?.user?.email}</strong> —
          กรุณาออกจากระบบแล้วเข้าใหม่ด้วยอีเมลที่ถูกเชิญ
        </p>
      </Card>
    );
  }

  // ล็อกอิน + อีเมลตรง
  return (
    <Card>
      {header}
      <AcceptInviteButton token={token} />
    </Card>
  );
}

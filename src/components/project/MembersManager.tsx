"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Modal } from "@/components/ui/Modal";
import { Avatar } from "@/components/ui/Avatar";
import { PROJECT_ROLES, type ProjectRole } from "@/server/auth/rbac";
import {
  inviteMemberAction,
  changeMemberRoleAction,
  removeMemberAction,
  revokeInvitationAction,
  type InviteFormState,
} from "@/app/(app)/projects/[projectKey]/settings/actions";

export interface MemberRow {
  id: string;
  name: string;
  image: string | null;
  role: ProjectRole;
}

interface PendingInvite {
  id: string;
  email: string;
  role: ProjectRole;
  token: string;
}

const initialInvite: InviteFormState = {};
const inputClass =
  "border-2 border-border bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-accent";

function inviteLink(token: string): string {
  if (typeof window === "undefined") return `/invite/${token}`;
  return `${window.location.origin}/invite/${token}`;
}

/**
 * คัดลอกลิงก์ไปคลิปบอร์ด — ใช้ navigator.clipboard เมื่อมี (secure context),
 * ตกไปใช้ execCommand("copy") แบบเดิมเมื่อไม่มี (เช่น http ล้วน/เบราว์เซอร์เก่า),
 * และคืนค่า false เมื่อคัดลอกไม่สำเร็จเลยเพื่อให้ผู้เรียกโชว์ fallback ให้ผู้ใช้เอง
 */
async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    throw new Error("clipboard API unavailable");
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

export function MembersManager({
  projectKey,
  members,
  invitations,
  currentUserId,
  canManage,
}: {
  projectKey: string;
  members: MemberRow[];
  invitations: PendingInvite[];
  currentUserId: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [addOpen, setAddOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<MemberRow | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<PendingInvite | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const adminCount = useMemo(
    () => members.filter((m) => m.role === "Admin").length,
    [members],
  );
  const isLastAdmin = (m: MemberRow) => m.role === "Admin" && adminCount === 1;

  function changeRole(targetUserId: string, role: string) {
    setRowError(null);
    startTransition(async () => {
      const res = await changeMemberRoleAction(projectKey, targetUserId, role);
      // <select> ผูก value={m.role} จาก props ที่มาจาก server แต่ DOM ของ
      // <select> เองได้ commit ค่าที่ผู้ใช้เลือกไปแล้วทันทีตอน onChange (React
      // ยังไม่ re-render ทับจนกว่า props ใหม่มาถึง) — ถ้า action ถูกปฏิเสธ (เช่น
      // Manager เลือก Admin) ต้อง router.refresh() ด้วยเหมือนกันเพื่อดึง role
      // จริงจาก server กลับมาแสดง ไม่งั้นแถวนี้จะค้างโชว์ค่าที่ถูกปฏิเสธไปแล้ว
      router.refresh();
      if ("error" in res) setRowError(res.error);
    });
  }

  function confirmRemove() {
    if (!removeTarget) return;
    const target = removeTarget;
    setRemoveTarget(null);
    setRowError(null);
    startTransition(async () => {
      const res = await removeMemberAction(projectKey, target.id);
      if ("error" in res) setRowError(res.error);
      else router.refresh();
    });
  }

  function confirmRevoke() {
    if (!revokeTarget) return;
    const target = revokeTarget;
    setRevokeTarget(null);
    setRowError(null);
    startTransition(async () => {
      const res = await revokeInvitationAction(projectKey, target.id);
      if ("error" in res) setRowError(res.error);
      else router.refresh();
    });
  }

  async function copyInviteLink(id: string, token: string) {
    const ok = await copyToClipboard(inviteLink(token));
    if (ok) {
      setCopiedId(id);
      setRowError(null);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2000);
    } else {
      setRowError(
        `คัดลอกอัตโนมัติไม่สำเร็จ กรุณาคัดลอกลิงก์นี้ด้วยตนเอง: ${inviteLink(token)}`,
      );
    }
  }

  return (
    <section className="mt-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted">
          {members.length} คน
        </span>
        {canManage && (
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="btn-block border-2 border-border-strong bg-accent px-3 py-1.5 text-xs font-bold text-white hover:bg-accent-hover"
          >
            + เพิ่มสมาชิก
          </button>
        )}
      </div>

      {rowError && (
        <p className="border-2 border-fire bg-fire-soft px-3 py-2 text-xs font-semibold text-fire">
          {rowError}
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {members.map((m) => (
          <li
            key={m.id}
            className="flex items-center gap-2.5 border-2 border-border bg-surface px-3 py-2"
          >
            <Avatar id={m.id} name={m.name} image={m.image} size="sm" />
            <span className="flex-1 text-sm font-medium">
              {m.name}
              {m.id === currentUserId && (
                <span className="ml-1 text-xs text-muted">(คุณ)</span>
              )}
            </span>
            {canManage ? (
              <>
                <select
                  value={m.role}
                  disabled={isPending || isLastAdmin(m)}
                  onChange={(e) => changeRole(m.id, e.target.value)}
                  title={
                    isLastAdmin(m) ? "ต้องมี Admin อย่างน้อย 1 คน" : undefined
                  }
                  className={`${inputClass} py-1 disabled:opacity-40`}
                  aria-label={`บทบาทของ ${m.name}`}
                >
                  {PROJECT_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setRemoveTarget(m)}
                  disabled={isPending || isLastAdmin(m)}
                  title={
                    isLastAdmin(m) ? "ต้องมี Admin อย่างน้อย 1 คน" : undefined
                  }
                  className="border-2 border-fire px-2 py-1 text-xs font-bold text-fire transition-colors hover:bg-fire hover:text-white disabled:opacity-30"
                >
                  เอาออก
                </button>
              </>
            ) : (
              <span className="border border-border bg-surface-hover px-2 py-0.5 text-xs font-semibold text-muted">
                {m.role}
              </span>
            )}
          </li>
        ))}
      </ul>

      {canManage && invitations.length > 0 && (
        <div className="mt-2 flex flex-col gap-2">
          <h3 className="text-xs font-semibold text-muted">
            คำเชิญที่รออยู่ ({invitations.length})
          </h3>
          <ul className="flex flex-col gap-1.5">
            {invitations.map((inv) => (
              <li
                key={inv.id}
                className="flex items-center gap-2 border-2 border-dashed border-border bg-surface px-3 py-2 text-sm"
              >
                <span className="flex-1">{inv.email}</span>
                <span className="border border-border bg-surface-hover px-2 py-0.5 text-xs font-semibold text-muted">
                  {inv.role}
                </span>
                <button
                  type="button"
                  onClick={() => copyInviteLink(inv.id, inv.token)}
                  className="border-2 border-accent px-2 py-1 text-xs font-bold text-accent transition-colors hover:bg-accent-soft"
                >
                  {copiedId === inv.id ? "คัดลอกแล้ว" : "คัดลอกลิงก์"}
                </button>
                <button
                  type="button"
                  onClick={() => setRevokeTarget(inv)}
                  disabled={isPending}
                  className="border-2 border-fire px-2 py-1 text-xs font-bold text-fire transition-colors hover:bg-fire hover:text-white disabled:opacity-40"
                >
                  ยกเลิก
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* mount เฉพาะตอนเปิด — AddMemberModal ถือ useActionState ของตัวเอง
          (banner สำเร็จ/ลิงก์ค้าง) ถ้าคง mount ไว้ตลอดแบบ Modal อื่น ๆ ในไฟล์นี้
          ปิดแล้วเปิดใหม่จะยังเห็นผลของคำเชิญรอบก่อนค้างอยู่ (Modal คืน null แค่
          children แต่ state ของ useActionState ใน component แม่ไม่ได้รีเซ็ต) —
          unmount/remount ทั้ง component ตอนปิด/เปิดใหม่ให้ state เริ่มใหม่เสมอ
          Modal เองไม่มี exit animation อยู่แล้ว (return null ทันที) จึง unmount
          ตรงนี้ได้โดยไม่ตัดจบ transition ใด ๆ */}
      {addOpen && (
        <AddMemberModal
          projectKey={projectKey}
          open={addOpen}
          onClose={() => setAddOpen(false)}
          onDone={() => router.refresh()}
        />
      )}

      <Modal
        open={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        title="เอาสมาชิกออก"
        size="sm"
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm">
            เอา <strong>{removeTarget?.name}</strong> ออกจากโปรเจกต์นี้?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRemoveTarget(null)}
              className="btn-block border-2 border-border-strong bg-surface px-3 py-2 text-sm font-bold hover:bg-surface-hover"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={confirmRemove}
              className="btn-block border-2 border-border-strong bg-fire px-3 py-2 text-sm font-bold text-white hover:opacity-90"
            >
              เอาออก
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={revokeTarget !== null}
        onClose={() => setRevokeTarget(null)}
        title="ยกเลิกคำเชิญ"
        size="sm"
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm">
            ยกเลิกคำเชิญของ <strong>{revokeTarget?.email}</strong>?
            ลิงก์เชิญนี้จะใช้ไม่ได้อีก
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRevokeTarget(null)}
              className="btn-block border-2 border-border-strong bg-surface px-3 py-2 text-sm font-bold hover:bg-surface-hover"
            >
              ปิด
            </button>
            <button
              type="button"
              onClick={confirmRevoke}
              className="btn-block border-2 border-border-strong bg-fire px-3 py-2 text-sm font-bold text-white hover:opacity-90"
            >
              ยกเลิกคำเชิญ
            </button>
          </div>
        </div>
      </Modal>
    </section>
  );
}

function AddMemberModal({
  projectKey,
  open,
  onClose,
  onDone,
}: {
  projectKey: string;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState(
    inviteMemberAction.bind(null, projectKey),
    initialInvite,
  );
  const [copied, setCopied] = useState(false);

  async function copyPendingLink(token: string) {
    const ok = await copyToClipboard(inviteLink(token));
    setCopied(ok);
    if (ok) setTimeout(() => setCopied(false), 2000);
  }

  function handleClose() {
    setCopied(false);
    onClose();
    if (state.added || state.pending) onDone();
  }

  return (
    <Modal open={open} onClose={handleClose} title="เพิ่มสมาชิก" size="sm">
      <form action={formAction} className="flex flex-col gap-3" noValidate>
        {state.error && (
          <p className="border-2 border-fire bg-fire-soft px-3 py-2 text-xs font-semibold text-fire">
            {state.error}
          </p>
        )}

        {state.added && (
          <p className="border-2 border-pipe bg-pipe-soft px-3 py-2 text-xs font-semibold text-pipe">
            เพิ่ม {state.added} เข้าโปรเจกต์แล้ว
          </p>
        )}

        {state.pending && (
          <div className="flex flex-col gap-1 border-2 border-accent bg-accent-soft px-3 py-2 text-xs">
            <span>
              {state.pending.email} ยังไม่มีบัญชี — ส่งลิงก์นี้ให้เขาสมัคร:
            </span>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={inviteLink(state.pending.token)}
                className={`${inputClass} flex-1 py-1 text-xs`}
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                type="button"
                onClick={() => copyPendingLink(state.pending!.token)}
                className="border-2 border-border-strong bg-accent px-2 py-1 font-bold text-white"
              >
                {copied ? "คัดลอกแล้ว" : "คัดลอก"}
              </button>
            </div>
          </div>
        )}

        <label className="flex flex-col gap-1 text-sm">
          <span>อีเมล</span>
          <input
            name="email"
            type="email"
            required
            className={inputClass}
            placeholder="name@example.com"
          />
          {state.fieldErrors?.email && (
            <span className="text-xs text-red-600">
              {state.fieldErrors.email}
            </span>
          )}
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span>บทบาท</span>
          <select name="role" defaultValue="Member" className={inputClass}>
            {PROJECT_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={handleClose}
            className="btn-block border-2 border-border-strong bg-surface px-3 py-2 text-sm font-bold hover:bg-surface-hover"
          >
            ปิด
          </button>
          <button
            type="submit"
            disabled={pending}
            className="btn-block border-2 border-border-strong bg-accent px-4 py-2 text-sm font-bold text-white hover:bg-accent-hover disabled:opacity-60"
          >
            {pending ? "กำลังเชิญ…" : "เชิญ"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

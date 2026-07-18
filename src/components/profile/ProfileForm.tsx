"use client";

import { useActionState, useRef, useState } from "react";

import {
  updateProfileAction,
  type ProfileFormState,
} from "@/app/(app)/profile/actions";
import { Avatar } from "@/components/ui/Avatar";

const initialState: ProfileFormState = {};

const inputClass =
  "rounded-xl border-2 border-border bg-background px-3 py-2 text-sm outline-none focus:border-accent";

const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8MB ก่อนย่อ

/** ย่อรูปเป็นสี่เหลี่ยมจัตุรัส 128px (cover-crop) แล้วคืน data URL (JPEG) */
function resizeToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("อ่านไฟล์ไม่สำเร็จ"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("ไฟล์รูปเสียหรือไม่รองรับ"));
      img.onload = () => {
        const SIZE = 128;
        const canvas = document.createElement("canvas");
        canvas.width = SIZE;
        canvas.height = SIZE;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("ประมวลผลรูปไม่สำเร็จ"));
        const scale = Math.max(SIZE / img.width, SIZE / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (SIZE - w) / 2, (SIZE - h) / 2, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function ProfileForm({
  userId,
  name: initialName,
  email,
  image: initialImage,
}: {
  userId: string;
  name: string;
  email: string;
  image: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    updateProfileAction,
    initialState,
  );
  const [name, setName] = useState(initialName);
  // "" = ไม่มีรูป/ลบรูป; อื่น ๆ = data URL หรือ URL เดิม
  const [image, setImage] = useState(initialImage ?? "");
  const [fileError, setFileError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // เลือกไฟล์เดิมซ้ำได้
    if (!file) return;
    setFileError(null);
    if (!file.type.startsWith("image/")) {
      setFileError("กรุณาเลือกไฟล์รูปภาพ");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setFileError("ไฟล์ใหญ่เกิน 8MB");
      return;
    }
    try {
      setImage(await resizeToDataUrl(file));
    } catch (err) {
      setFileError(err instanceof Error ? err.message : "อัปโหลดไม่สำเร็จ");
    }
  }

  return (
    <form
      action={formAction}
      className="flex flex-col gap-6 rounded-2xl border-2 border-border bg-surface p-6"
      noValidate
    >
      {state.ok && (
        <p
          role="status"
          className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300"
        >
          บันทึกโปรไฟล์เรียบร้อยแล้ว
        </p>
      )}
      {state.error && (
        <p
          role="alert"
          className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300"
        >
          {state.error}
        </p>
      )}

      {/* รูปโปรไฟล์ */}
      <div className="flex items-center gap-5">
        <Avatar
          id={userId}
          name={name || email}
          image={image || null}
          size="lg"
        />
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="btn-block rounded-full border-2 border-border bg-background px-4 py-1.5 text-sm font-semibold transition-colors hover:bg-surface-hover"
            >
              อัปโหลดรูป
            </button>
            {image && (
              <button
                type="button"
                onClick={() => {
                  setImage("");
                  setFileError(null);
                }}
                className="rounded-md px-3 py-1.5 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-foreground"
              >
                ลบรูป
              </button>
            )}
          </div>
          <p className="text-xs text-muted">
            รองรับ JPG/PNG/GIF · ระบบจะย่อเป็นสี่เหลี่ยม 128px ให้อัตโนมัติ
          </p>
          {fileError && <p className="text-xs text-red-600">{fileError}</p>}
        </div>
      </div>

      {/* input ไฟล์ซ่อน + ค่าที่ส่งจริง */}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        onChange={onPick}
        className="hidden"
      />
      <input type="hidden" name="image" value={image} />

      <label className="flex max-w-md flex-col gap-1 text-sm">
        <span className="font-medium">ชื่อที่แสดง</span>
        <input
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          className={inputClass}
        />
        {state.fieldErrors?.name && (
          <span className="text-xs text-red-600">{state.fieldErrors.name}</span>
        )}
      </label>

      <label className="flex max-w-md flex-col gap-1 text-sm">
        <span className="font-medium">อีเมล</span>
        <input
          value={email}
          disabled
          className={`${inputClass} cursor-not-allowed text-muted`}
        />
        <span className="text-xs text-muted">
          อีเมลใช้เข้าสู่ระบบ แก้ไขไม่ได้
        </span>
      </label>

      <button
        type="submit"
        disabled={pending}
        className="btn-block self-start rounded-full bg-accent px-6 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
      >
        {pending ? "กำลังบันทึก…" : "บันทึก"}
      </button>
    </form>
  );
}

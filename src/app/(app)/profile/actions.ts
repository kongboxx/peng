"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/server/auth/session";
import { unstable_update } from "@/server/auth/auth";
import { updateProfile } from "@/server/services/profile.service";
import { updateProfileSchema } from "@/server/validation/profile.schema";
import { isAppError } from "@/server/errors/AppError";
import { zodFieldErrors, type FormState } from "@/lib/form";

export interface ProfileFormState extends FormState {
  ok?: boolean;
}

export async function updateProfileAction(
  _prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const { userId } = await requireUser();

  const rawImage = formData.get("image");
  const parsed = updateProfileSchema.safeParse({
    name: formData.get("name"),
    image: typeof rawImage === "string" ? rawImage : undefined,
  });
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error) };

  let result;
  try {
    result = await updateProfile(userId, parsed.data);
  } catch (err) {
    if (isAppError(err)) return { error: err.message };
    console.error("[updateProfileAction]", err);
    return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
  }

  // sync session (name/image ใน JWT) เผื่อส่วนอื่นอ่านจาก session.user
  await unstable_update({
    user: { name: result.name, image: result.image ?? null },
  });
  // header อ่านโปรไฟล์จาก DB ใน layout → รีเฟรชให้เห็น avatar ใหม่ทันที
  revalidatePath("/", "layout");

  return { ok: true };
}

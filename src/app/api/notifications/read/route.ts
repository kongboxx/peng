import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import { markRead } from "@/server/services/notification.service";

/** ทำเครื่องหมายอ่านแล้ว — body { ids?: string[] } (ไม่ส่ง ids = อ่านทั้งหมด) */
export const POST = withErrorHandling(async (req: NextRequest) => {
  const { userId } = await requireUser();
  const body = (await req.json().catch(() => ({}))) as { ids?: string[] };
  const updated = await markRead(userId, body.ids);
  return jsonOk({ updated });
});

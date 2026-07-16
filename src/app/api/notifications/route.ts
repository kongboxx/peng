import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import {
  listForUser,
  unreadCount,
} from "@/server/services/notification.service";

export const GET = withErrorHandling(async (req: NextRequest) => {
  const { userId } = await requireUser();
  const unreadOnly = req.nextUrl.searchParams.get("unread") === "1";
  const [notifications, unread] = await Promise.all([
    listForUser(userId, { unreadOnly, limit: 30 }),
    unreadCount(userId),
  ]);
  return jsonOk({ notifications, unread });
});

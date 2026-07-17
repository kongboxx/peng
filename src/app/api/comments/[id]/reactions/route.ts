import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import { toggleReaction } from "@/server/services/comment.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** สลับ reaction (กด/ยกเลิก) ของตัวเองบนคอมเมนต์ */
export const POST = withErrorHandling(
  async (req: NextRequest, ctx: RouteContext) => {
    const { id } = await ctx.params;
    const { userId } = await requireUser();
    const { emoji } = await req.json();
    const comment = await toggleReaction(id, emoji, userId);
    return jsonOk({ comment });
  },
);

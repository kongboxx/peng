import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import { deleteSavedFilter } from "@/server/services/saved-filter.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const DELETE = withErrorHandling(
  async (_req: NextRequest, ctx: RouteContext) => {
    const { id } = await ctx.params;
    const { userId } = await requireUser();
    await deleteSavedFilter(id, userId);
    return jsonOk({ ok: true });
  },
);

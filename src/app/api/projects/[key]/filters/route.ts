import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import {
  listSavedFilters,
  createSavedFilter,
} from "@/server/services/saved-filter.service";

interface RouteContext {
  params: Promise<{ key: string }>;
}

export const GET = withErrorHandling(
  async (_req: NextRequest, ctx: RouteContext) => {
    const { key } = await ctx.params;
    const { userId } = await requireUser();
    const filters = await listSavedFilters(key, userId);
    return jsonOk({ filters });
  },
);

export const POST = withErrorHandling(
  async (req: NextRequest, ctx: RouteContext) => {
    const { key } = await ctx.params;
    const { userId } = await requireUser();
    const body = await req.json();
    const filter = await createSavedFilter(key, body, userId);
    return jsonOk({ filter }, { status: 201 });
  },
);

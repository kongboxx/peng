import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import { bulkUpdateIssues } from "@/server/services/bulk.service";

interface RouteContext {
  params: Promise<{ key: string }>;
}

export const PATCH = withErrorHandling(
  async (req: NextRequest, ctx: RouteContext) => {
    const { key } = await ctx.params;
    const { userId } = await requireUser();
    const body = await req.json();
    const patches = await bulkUpdateIssues(key, body, userId);
    return jsonOk({ patches });
  },
);

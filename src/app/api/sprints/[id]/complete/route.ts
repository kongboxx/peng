import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import { completeSprint } from "@/server/services/sprint.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const POST = withErrorHandling(
  async (req: NextRequest, ctx: RouteContext) => {
    const { id } = await ctx.params;
    const { userId } = await requireUser();
    const body = await req.json().catch(() => ({}));
    const sprint = await completeSprint(id, body, userId);
    return jsonOk({ sprint });
  },
);

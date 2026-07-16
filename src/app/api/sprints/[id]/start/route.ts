import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import { startSprint } from "@/server/services/sprint.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const POST = withErrorHandling(
  async (_req: NextRequest, ctx: RouteContext) => {
    const { id } = await ctx.params;
    const { userId } = await requireUser();
    const sprint = await startSprint(id, userId);
    return jsonOk({ sprint });
  },
);

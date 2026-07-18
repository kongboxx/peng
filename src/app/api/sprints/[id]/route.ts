import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import { updateSprint } from "@/server/services/sprint.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const PATCH = withErrorHandling(
  async (req: NextRequest, ctx: RouteContext) => {
    const { id } = await ctx.params;
    const { userId } = await requireUser();
    const body = await req.json();
    const sprint = await updateSprint(id, body, userId);
    return jsonOk({ sprint });
  },
);

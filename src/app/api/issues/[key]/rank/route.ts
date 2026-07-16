import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import { moveIssue } from "@/server/services/backlog.service";

interface RouteContext {
  params: Promise<{ key: string }>;
}

export const PATCH = withErrorHandling(
  async (req: NextRequest, ctx: RouteContext) => {
    const { key } = await ctx.params;
    const { userId } = await requireUser();
    const body = (await req.json()) as {
      prevRank?: string | null;
      nextRank?: string | null;
      sprintId?: string | null;
    };
    const issue = await moveIssue(key, body, userId);
    return jsonOk({ issue });
  },
);

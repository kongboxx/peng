import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import { transitionIssue } from "@/server/services/transition.service";

interface RouteContext {
  params: Promise<{ key: string }>;
}

export const POST = withErrorHandling(
  async (req: NextRequest, ctx: RouteContext) => {
    const { key } = await ctx.params;
    const { userId } = await requireUser();
    const body = (await req.json()) as {
      toStatusId?: string;
      expectedVersion?: number;
      resolution?: string;
      prevRank?: string | null;
      nextRank?: string | null;
    };
    const issue = await transitionIssue(key, body.toStatusId ?? "", userId, {
      expectedVersion: body.expectedVersion,
      resolution: body.resolution,
      prevRank: body.prevRank,
      nextRank: body.nextRank,
    });
    return jsonOk({ issue });
  },
);

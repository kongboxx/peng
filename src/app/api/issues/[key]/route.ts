import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import { getIssueForUser, updateIssue } from "@/server/services/issue.service";

interface RouteContext {
  params: Promise<{ key: string }>;
}

export const GET = withErrorHandling(
  async (_req: NextRequest, ctx: RouteContext) => {
    const { key } = await ctx.params;
    const { userId } = await requireUser();
    const { issue, role } = await getIssueForUser(key, userId);
    return jsonOk({ issue, role });
  },
);

export const PATCH = withErrorHandling(
  async (req: NextRequest, ctx: RouteContext) => {
    const { key } = await ctx.params;
    const { userId } = await requireUser();
    const body = await req.json();
    const issue = await updateIssue(key, body, userId);
    return jsonOk({ issue });
  },
);

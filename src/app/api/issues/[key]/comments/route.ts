import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import {
  listCommentsForIssue,
  createComment,
} from "@/server/services/comment.service";

interface RouteContext {
  params: Promise<{ key: string }>;
}

export const GET = withErrorHandling(
  async (_req: NextRequest, ctx: RouteContext) => {
    const { key } = await ctx.params;
    const { userId } = await requireUser();
    const comments = await listCommentsForIssue(key, userId);
    return jsonOk({ comments });
  },
);

export const POST = withErrorHandling(
  async (req: NextRequest, ctx: RouteContext) => {
    const { key } = await ctx.params;
    const { userId } = await requireUser();
    const body = await req.json();
    const comment = await createComment(key, body, userId);
    return jsonOk({ comment }, { status: 201 });
  },
);

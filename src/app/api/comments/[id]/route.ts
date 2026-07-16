import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import {
  updateComment,
  deleteComment,
} from "@/server/services/comment.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const PATCH = withErrorHandling(
  async (req: NextRequest, ctx: RouteContext) => {
    const { id } = await ctx.params;
    const { userId } = await requireUser();
    const body = await req.json();
    const comment = await updateComment(id, body, userId);
    return jsonOk({ comment });
  },
);

export const DELETE = withErrorHandling(
  async (_req: NextRequest, ctx: RouteContext) => {
    const { id } = await ctx.params;
    const { userId } = await requireUser();
    const result = await deleteComment(id, userId);
    return jsonOk(result);
  },
);

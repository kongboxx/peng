import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import { createSprint, listSprints } from "@/server/services/sprint.service";

interface RouteContext {
  params: Promise<{ key: string }>;
}

export const GET = withErrorHandling(
  async (_req: NextRequest, ctx: RouteContext) => {
    const { key } = await ctx.params;
    const { userId } = await requireUser();
    const sprints = await listSprints(key, userId);
    return jsonOk({ sprints });
  },
);

export const POST = withErrorHandling(
  async (req: NextRequest, ctx: RouteContext) => {
    const { key } = await ctx.params;
    const { userId } = await requireUser();
    const body = await req.json();
    const sprint = await createSprint(key, body, userId);
    return jsonOk({ sprint }, { status: 201 });
  },
);

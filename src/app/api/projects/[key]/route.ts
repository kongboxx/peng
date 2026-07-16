import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import {
  getProjectForUser,
  updateProject,
} from "@/server/services/project.service";

interface RouteContext {
  params: Promise<{ key: string }>;
}

export const GET = withErrorHandling(
  async (_req: NextRequest, ctx: RouteContext) => {
    const { key } = await ctx.params;
    const { userId } = await requireUser();
    const { project, role } = await getProjectForUser(key, userId);
    return jsonOk({ project, role });
  },
);

export const PATCH = withErrorHandling(
  async (req: NextRequest, ctx: RouteContext) => {
    const { key } = await ctx.params;
    const { userId } = await requireUser();
    const body = await req.json();
    const project = await updateProject(key, body, userId);
    return jsonOk({ project });
  },
);

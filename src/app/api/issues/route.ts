import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { errors } from "@/server/errors/AppError";
import { requireUser } from "@/server/auth/session";
import { enforceRateLimit, RATE_LIMITS } from "@/server/security/rate-limit";
import {
  createIssue,
  listIssuesForProject,
} from "@/server/services/issue.service";

export const GET = withErrorHandling(async (req: NextRequest) => {
  const { userId } = await requireUser();
  const projectKey = new URL(req.url).searchParams.get("projectKey");
  if (!projectKey) {
    throw errors.validation("ต้องระบุ projectKey", "projectKey");
  }
  const issues = await listIssuesForProject(projectKey, userId);
  return jsonOk({ issues });
});

export const POST = withErrorHandling(async (req: NextRequest) => {
  const { userId } = await requireUser();
  enforceRateLimit(
    `create:${userId}`,
    RATE_LIMITS.create.limit,
    RATE_LIMITS.create.windowMs,
  );
  const body = (await req.json()) ?? {};
  const { projectKey, ...input } = body;
  if (!projectKey) {
    throw errors.validation("ต้องระบุ projectKey", "projectKey");
  }
  const issue = await createIssue(projectKey, input, userId);
  return jsonOk({ issue }, { status: 201 });
});

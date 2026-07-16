import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser, requireUserWithOrg } from "@/server/auth/session";
import {
  createProject,
  listProjectsForUser,
} from "@/server/services/project.service";

export const GET = withErrorHandling(async () => {
  const { userId } = await requireUser();
  const projects = await listProjectsForUser(userId);
  return jsonOk({ projects });
});

export const POST = withErrorHandling(async (req: NextRequest) => {
  const { userId, orgId } = await requireUserWithOrg();
  const body = await req.json();
  const project = await createProject(body, {
    userId,
    orgId,
    orgRole: "Admin",
  });
  return jsonOk({ project }, { status: 201 });
});

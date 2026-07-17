import type { NextRequest } from "next/server";

import { withErrorHandling, jsonOk } from "@/server/errors/http";
import { requireUser } from "@/server/auth/session";
import { searchIssues } from "@/server/services/search.service";

export const GET = withErrorHandling(async (req: NextRequest) => {
  const { userId } = await requireUser();
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const results = await searchIssues(userId, q);
  return jsonOk({ results });
});

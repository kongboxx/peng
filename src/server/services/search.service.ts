import { Types } from "mongoose";

import { connectDB } from "@/server/db/connect";
import { Issue, Project, type IIssue, type IProject } from "@/server/models";

export interface SearchResult {
  key: string;
  summary: string;
  projectKey: string;
  projectName: string;
  typeIcon: string;
  statusCategory: string;
}

/** escape อักขระพิเศษของ regex เพื่อให้ค้นด้วยข้อความดิบได้ปลอดภัย */
function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

type ProjectLite = Pick<IProject, "_id" | "key" | "name" | "issueTypes">;

/**
 * ค้นหางาน (issue) ข้ามทุกโปรเจกต์ที่ user เป็นสมาชิก (FR — global search).
 * จับคู่แบบ substring กับ key หรือ summary (case-insensitive) เรียงตามแก้ไขล่าสุด.
 */
export async function searchIssues(
  userId: string,
  query: string,
  limit = 8,
): Promise<SearchResult[]> {
  const q = query.trim();
  if (!q) return [];

  await connectDB();

  const projects = await Project.find({
    "members.userId": new Types.ObjectId(userId),
    deletedAt: null,
  })
    .select("key name issueTypes")
    .lean<ProjectLite[]>();
  if (projects.length === 0) return [];

  const projectMap = new Map(projects.map((p) => [p._id.toString(), p]));
  const projectIds = projects.map((p) => p._id);

  const rx = new RegExp(escapeRegex(q), "i");
  const issues = await Issue.find({
    projectId: { $in: projectIds },
    deletedAt: null,
    $or: [{ key: rx }, { summary: rx }],
  })
    .sort({ updatedAt: -1 })
    .limit(limit)
    .lean<IIssue[]>();

  return issues.map((i) => {
    const p = projectMap.get(i.projectId.toString());
    const type = p?.issueTypes.find(
      (t) => t._id.toString() === i.typeId.toString(),
    );
    return {
      key: i.key,
      summary: i.summary,
      projectKey: p?.key ?? "",
      projectName: p?.name ?? "",
      typeIcon: type?.icon ?? "•",
      statusCategory: i.statusCategory,
    };
  });
}

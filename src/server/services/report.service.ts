import { connectDB } from "@/server/db/connect";
import { Issue, type IProject } from "@/server/models";
import { PRIORITIES } from "@/lib/constants";
import { getProjectForUser, getMemberDirectory } from "./project.service";

/** ชิ้นข้อมูลสำหรับกราฟแท่ง/โดนัท (label + จำนวน + ไอคอน/สีถ้ามี) */
export interface CountSlice {
  key: string;
  label: string;
  count: number;
  icon?: string;
}

export interface ResolvedItem {
  key: string;
  summary: string;
  typeIcon: string;
  resolvedAt: string;
}

/** สรุปรายงานของโปรเจกต์ (T-report) — นับจาก issue ที่ยังไม่ลบ */
export interface ProjectReport {
  total: number;
  byCategory: { todo: number; inProgress: number; done: number };
  completionPct: number;
  unassigned: number;
  points: { total: number; done: number };
  byType: CountSlice[];
  byPriority: CountSlice[];
  byAssignee: CountSlice[];
  recentlyResolved: ResolvedItem[];
}

interface IdCount {
  _id: string | null;
  count: number;
}

/** รวมยอด $facet ครั้งเดียว แล้ว map id → label ด้วย config ที่โหลดมาแล้ว */
export async function getProjectReport(
  projectKey: string,
  userId: string,
): Promise<{ report: ProjectReport; project: IProject }> {
  const { project } = await getProjectForUser(projectKey, userId);
  await connectDB();

  const directory = await getMemberDirectory(project);
  const nameById = new Map(directory.map((m) => [m.id, m.name]));

  const match = { projectId: project._id, deletedAt: null };

  const [facet] = await Issue.aggregate<{
    total: { count: number }[];
    byCategory: IdCount[];
    byType: IdCount[];
    byPriority: IdCount[];
    byAssignee: IdCount[];
    points: { total: number; done: number }[];
    recentlyResolved: {
      key: string;
      summary: string;
      typeId: string;
      resolvedAt: Date;
    }[];
  }>([
    { $match: match },
    {
      $facet: {
        total: [{ $count: "count" }],
        byCategory: [
          { $group: { _id: "$statusCategory", count: { $sum: 1 } } },
        ],
        byType: [
          { $group: { _id: { $toString: "$typeId" }, count: { $sum: 1 } } },
        ],
        byPriority: [{ $group: { _id: "$priority", count: { $sum: 1 } } }],
        byAssignee: [
          {
            $group: {
              _id: {
                $cond: [
                  { $ifNull: ["$assigneeId", false] },
                  { $toString: "$assigneeId" },
                  null,
                ],
              },
              count: { $sum: 1 },
            },
          },
        ],
        points: [
          {
            $group: {
              _id: null,
              total: { $sum: { $ifNull: ["$storyPoints", 0] } },
              done: {
                $sum: {
                  $cond: [
                    { $eq: ["$statusCategory", "DONE"] },
                    { $ifNull: ["$storyPoints", 0] },
                    0,
                  ],
                },
              },
            },
          },
        ],
        recentlyResolved: [
          { $match: { resolvedAt: { $ne: null } } },
          { $sort: { resolvedAt: -1 } },
          { $limit: 5 },
          {
            $project: {
              _id: 0,
              key: 1,
              summary: 1,
              typeId: { $toString: "$typeId" },
              resolvedAt: 1,
            },
          },
        ],
      },
    },
  ]);

  const total = facet.total[0]?.count ?? 0;
  const catCount = (c: string) =>
    facet.byCategory.find((x) => x._id === c)?.count ?? 0;
  const done = catCount("DONE");
  const byCategory = {
    todo: catCount("TODO"),
    inProgress: catCount("IN_PROGRESS"),
    done,
  };

  // by type — เรียงตามลำดับ type ใน project (Epic → … → Subtask ตาม config)
  const typeCount = new Map(facet.byType.map((x) => [x._id, x.count]));
  const byType: CountSlice[] = project.issueTypes
    .map((t) => ({
      key: t._id.toString(),
      label: t.name,
      icon: t.icon,
      count: typeCount.get(t._id.toString()) ?? 0,
    }))
    .filter((s) => s.count > 0);

  // by priority — เรียงตาม PRIORITIES (สูง→ต่ำ)
  const prioCount = new Map(facet.byPriority.map((x) => [x._id, x.count]));
  const byPriority: CountSlice[] = PRIORITIES.map((p) => ({
    key: p,
    label: p,
    count: prioCount.get(p) ?? 0,
  })).filter((s) => s.count > 0);

  // by assignee — คนที่มีงานมากสุดก่อน, "ยังไม่มอบหมาย" ไว้ท้าย
  const unassigned = facet.byAssignee.find((x) => x._id === null)?.count ?? 0;
  const byAssignee: CountSlice[] = facet.byAssignee
    .filter((x) => x._id !== null)
    .map((x) => ({
      key: x._id as string,
      label: nameById.get(x._id as string) ?? "ไม่ทราบผู้ใช้",
      count: x.count,
    }))
    .sort((a, b) => b.count - a.count);
  if (unassigned > 0) {
    byAssignee.push({
      key: "__unassigned__",
      label: "ยังไม่มอบหมาย",
      count: unassigned,
    });
  }

  const iconByType = new Map(
    project.issueTypes.map((t) => [t._id.toString(), t.icon]),
  );
  const recentlyResolved: ResolvedItem[] = facet.recentlyResolved.map((r) => ({
    key: r.key,
    summary: r.summary,
    typeIcon: iconByType.get(r.typeId) ?? "🔧",
    resolvedAt: r.resolvedAt.toISOString(),
  }));

  const pts = facet.points[0] ?? { total: 0, done: 0 };

  const report: ProjectReport = {
    total,
    byCategory,
    completionPct: total ? Math.round((done / total) * 100) : 0,
    unassigned,
    points: { total: pts.total, done: pts.done },
    byType,
    byPriority,
    byAssignee,
    recentlyResolved,
  };

  return { report, project };
}

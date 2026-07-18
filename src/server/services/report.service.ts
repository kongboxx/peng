import { Types } from "mongoose";

import { connectDB } from "@/server/db/connect";
import {
  Issue,
  Sprint,
  StatusHistory,
  type IProject,
  type ISprint,
} from "@/server/models";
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

// ─────────────────────────── Burndown (FR-008 / velocity) ───────────────────────────

export interface BurndownPoint {
  /** วันที่ (yyyy-MM-dd) */
  date: string;
  /** เส้นอุดมคติ (ลดเป็นเส้นตรงจาก committed → 0) */
  ideal: number;
  /** งานคงเหลือจริง — null สำหรับวันในอนาคต (ยังไม่ถึง) */
  remaining: number | null;
}

export type SprintBurndown =
  | { status: "none" }
  | { status: "no-dates"; sprintName: string }
  | {
      status: "ok";
      sprintName: string;
      start: string;
      end: string;
      committed: number;
      unit: "points" | "issues";
      points: BurndownPoint[];
    };

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_BURNDOWN_DAYS = 60;

/** normalize เป็นเที่ยงคืน UTC เพื่อเดินวันแบบไม่เพี้ยนตาม timezone */
function utcMidnight(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function ymd(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Burndown ของ sprint ที่กำลัง active (FR-008) — คำนวณงานคงเหลือรายวัน
 * เทียบเส้นอุดมคติ. หน่วยเป็น story points ถ้ามี ไม่งั้นนับเป็นจำนวนงาน.
 */
export async function getSprintBurndown(
  projectKey: string,
  userId: string,
): Promise<SprintBurndown> {
  const { project } = await getProjectForUser(projectKey, userId);
  await connectDB();

  const sprint = await Sprint.findOne({
    projectId: project._id,
    state: "ACTIVE",
  }).lean<ISprint>();
  if (!sprint) return { status: "none" };
  if (!sprint.startDate || !sprint.endDate) {
    return { status: "no-dates", sprintName: sprint.name };
  }

  const issues = await Issue.find({
    sprintId: sprint._id,
    deletedAt: null,
  })
    .select("_id storyPoints statusCategory")
    .lean<
      {
        _id: Types.ObjectId;
        storyPoints?: number | null;
        statusCategory: string;
      }[]
    >();

  const totalPoints = issues.reduce((s, i) => s + (i.storyPoints ?? 0), 0);
  const unit: "points" | "issues" = totalPoints > 0 ? "points" : "issues";
  const weight = (i: { storyPoints?: number | null }) =>
    unit === "points" ? (i.storyPoints ?? 0) : 1;
  const committed = issues.reduce((s, i) => s + weight(i), 0);

  // statusId ที่จัดอยู่หมวด DONE (ตาม workflow ของโปรเจกต์)
  const doneStatusIds = new Set(
    project.workflow.statuses
      .filter((s) => s.category === "DONE")
      .map((s) => s._id.toString()),
  );
  const doneOids = [...doneStatusIds].map((id) => new Types.ObjectId(id));

  // วันที่งานแต่ละใบ "เข้าหมวด DONE" ล่าสุด (จาก status history)
  // เทียบที่ statusCategory ตรง ๆ — doneStatusIds เป็นชุด "รหัสสถานะ" ไว้ query history เท่านั้น
  const doneIssues = issues.filter((i) => i.statusCategory === "DONE");
  const doneWeightById = new Map(
    doneIssues.map((i) => [i._id.toString(), weight(i)]),
  );
  const doneDateById = new Map<string, number>();
  if (doneIssues.length > 0) {
    const history = await StatusHistory.find({
      issueId: { $in: doneIssues.map((i) => i._id) },
      toStatusId: { $in: doneOids },
    })
      .select("issueId changedAt")
      .sort({ changedAt: 1 })
      .lean<{ issueId: Types.ObjectId; changedAt: Date }[]>();
    // sort asc → เขียนทับด้วยค่าล่าสุด (ครั้งที่เข้า DONE ล่าสุด)
    for (const h of history) {
      doneDateById.set(h.issueId.toString(), h.changedAt.getTime());
    }
    // งานที่ done แต่ไม่มีประวัติ (เช่น seed) → ถือว่าเสร็จตั้งแต่เริ่ม sprint
    for (const i of doneIssues) {
      const id = i._id.toString();
      if (!doneDateById.has(id))
        doneDateById.set(id, utcMidnight(sprint.startDate));
    }
  }

  const start = utcMidnight(sprint.startDate);
  const end = utcMidnight(sprint.endDate);
  const todayEnd = utcMidnight(new Date()) + DAY_MS - 1;
  const steps = Math.min(
    MAX_BURNDOWN_DAYS,
    Math.max(1, Math.round((end - start) / DAY_MS)),
  );

  const points: BurndownPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const dayStart = start + i * DAY_MS;
    const dayEnd = dayStart + DAY_MS - 1;
    const ideal = Math.round(((committed * (steps - i)) / steps) * 10) / 10;

    let remaining: number | null = null;
    if (dayStart <= todayEnd) {
      let burned = 0;
      for (const [id, w] of doneWeightById) {
        const doneAt = doneDateById.get(id);
        if (doneAt !== undefined && doneAt <= dayEnd) burned += w;
      }
      remaining = committed - burned;
    }
    points.push({ date: ymd(dayStart), ideal, remaining });
  }

  return {
    status: "ok",
    sprintName: sprint.name,
    start: ymd(start),
    end: ymd(end),
    committed,
    unit,
    points,
  };
}

export interface VelocitySprint {
  name: string;
  committed: number;
  completed: number;
}

/**
 * Velocity — เทียบ points ที่ commit vs ทำเสร็จ ของ sprint ที่ปิดแล้ว (BR-009).
 * ใช้ snapshot committedPoints/completedPoints ที่เก็บตอนปิด sprint.
 */
export async function getVelocity(
  projectKey: string,
  userId: string,
): Promise<VelocitySprint[]> {
  const { project } = await getProjectForUser(projectKey, userId);
  await connectDB();

  const sprints = await Sprint.find({
    projectId: project._id,
    state: "CLOSED",
  })
    .sort({ completedAt: 1, createdAt: 1 })
    .limit(8)
    .select("name committedPoints completedPoints")
    .lean<
      {
        name: string;
        committedPoints?: number | null;
        completedPoints?: number | null;
      }[]
    >();

  return sprints.map((s) => ({
    name: s.name,
    committed: s.committedPoints ?? 0,
    completed: s.completedPoints ?? 0,
  }));
}

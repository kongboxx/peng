import { connectDB } from "@/server/db/connect";
import { Issue, type IIssue, type IProject } from "@/server/models";
import { ISSUE_LEVEL, type StatusCategory } from "@/lib/constants";
import { getProjectForUser } from "./project.service";

/** Epic หนึ่งแท่งบน timeline (มุมมองสำหรับวาดแถบ + ความคืบหน้า) */
export interface RoadmapEpic {
  key: string;
  summary: string;
  typeIcon: string;
  statusName: string;
  statusCategory: StatusCategory;
  /** ช่วงเวลาของแท่ง (epoch ms, UTC) */
  start: number;
  end: number;
  /** true = ผู้ใช้ตั้งวันเอง, false = ระบบอนุมานให้ (สร้างเมื่อ/กำหนดส่งลูก) */
  startExplicit: boolean;
  endExplicit: boolean;
  childrenTotal: number;
  childrenDone: number;
  progressPct: number;
}

const DAY = 86_400_000;

/**
 * ข้อมูล roadmap/timeline ของโปรเจกต์ = Epic ทุกตัว + ช่วงเวลา + ความคืบหน้าจากงานลูก.
 * ช่วงเวลา: start = startDate ?? createdAt, end = dueDate ?? max(dueDate ลูก) ?? start+14วัน.
 */
export async function getRoadmap(
  projectKey: string,
  userId: string,
): Promise<{ project: IProject; epics: RoadmapEpic[]; now: number }> {
  const { project } = await getProjectForUser(projectKey, userId);
  await connectDB();

  const now = Date.now();
  const epicTypeIds = project.issueTypes
    .filter((t) => t.level === ISSUE_LEVEL.EPIC)
    .map((t) => t._id);
  if (epicTypeIds.length === 0) return { project, epics: [], now };

  const epics = await Issue.find({
    projectId: project._id,
    typeId: { $in: epicTypeIds },
    deletedAt: null,
  })
    .sort({ rank: 1, createdAt: 1 })
    .lean<IIssue[]>();
  if (epics.length === 0) return { project, epics: [], now };

  // งานลูกของ Epic ทั้งหมด (โหลดครั้งเดียว) → ใช้คิดความคืบหน้า + วันสิ้นสุดอนุมาน
  const epicIds = epics.map((e) => e._id);
  const children = await Issue.find({
    parentId: { $in: epicIds },
    deletedAt: null,
  })
    .select("parentId statusCategory dueDate")
    .lean<Pick<IIssue, "parentId" | "statusCategory" | "dueDate">[]>();

  const byParent = new Map<
    string,
    { total: number; done: number; maxDue: number | null }
  >();
  for (const c of children) {
    if (!c.parentId) continue;
    const pid = c.parentId.toString();
    const g = byParent.get(pid) ?? { total: 0, done: 0, maxDue: null };
    g.total++;
    if (c.statusCategory === "DONE") g.done++;
    if (c.dueDate) {
      const t = new Date(c.dueDate).getTime();
      if (g.maxDue === null || t > g.maxDue) g.maxDue = t;
    }
    byParent.set(pid, g);
  }

  const statusName = (id: string) =>
    project.workflow.statuses.find((s) => s._id.toString() === id)?.name ?? "";
  const typeIcon = (id: string) =>
    project.issueTypes.find((t) => t._id.toString() === id)?.icon ?? "•";

  const views: RoadmapEpic[] = epics.map((e) => {
    const g = byParent.get(e._id.toString()) ?? {
      total: 0,
      done: 0,
      maxDue: null,
    };
    const startExplicit = e.startDate != null;
    const start = startExplicit
      ? new Date(e.startDate as Date).getTime()
      : new Date(e.createdAt).getTime();
    const endExplicit = e.dueDate != null;
    let end = endExplicit
      ? new Date(e.dueDate as Date).getTime()
      : (g.maxDue ?? start + 14 * DAY);
    if (end < start) end = start + DAY; // กันแท่งติดลบ

    return {
      key: e.key,
      summary: e.summary,
      typeIcon: typeIcon(e.typeId.toString()),
      statusName: statusName(e.statusId.toString()),
      statusCategory: e.statusCategory,
      start,
      end,
      startExplicit,
      endExplicit,
      childrenTotal: g.total,
      childrenDone: g.done,
      progressPct: g.total ? Math.round((g.done / g.total) * 100) : 0,
    };
  });

  return { project, epics: views, now };
}

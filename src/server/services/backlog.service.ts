import { Types } from "mongoose";

import {
  Issue,
  Sprint,
  Project,
  type IIssue,
  type ISprint,
  type IProject,
} from "@/server/models";
import { errors } from "@/server/errors/AppError";
import { requirePermission, type ProjectRole } from "@/server/auth/rbac";
import { getProjectForUser, getMemberOptions } from "./project.service";
import { rankBetween } from "./rank.service";
import { ISSUE_LEVEL } from "@/lib/constants";

export interface BacklogCard {
  _id: string;
  key: string;
  summary: string;
  typeId: string;
  statusName: string;
  statusCategory: string;
  priority: string;
  storyPoints: number | null;
  assigneeId: string | null;
  sprintId: string | null;
  rank: string;
  version: number;
}

export interface SprintGroup {
  _id: string;
  name: string;
  goal: string | null;
  state: ISprint["state"];
  startDate: string | null;
  endDate: string | null;
  cards: BacklogCard[];
  points: number;
}

export interface BacklogView {
  projectKey: string;
  role: ProjectRole;
  typeIcons: Record<string, string>;
  /** id → ชื่อสถานะ — ให้ client ตั้งชื่อสถานะของการ์ดที่เพิ่งสร้างได้เอง
      โดยไม่ต้อง refresh ทั้งหน้า */
  statusNames: Record<string, string>;
  /** ชนิดงาน + สมาชิก — สำหรับฟอร์มสร้างงานเร็วในหน้า backlog */
  issueTypes: { id: string; name: string; icon?: string }[];
  members: { id: string; label: string }[];
  defaultTypeId: string;
  sprints: SprintGroup[];
  backlog: BacklogCard[];
  backlogPoints: number;
  /** ชื่อ default ของ sprint ถัดไป — นับรวม sprint ที่ปิดแล้วด้วย กันชื่อซ้ำ */
  nextSprintName: string;
}

function toCard(i: IIssue, statusName: Map<string, string>): BacklogCard {
  return {
    _id: i._id.toString(),
    key: i.key,
    summary: i.summary,
    typeId: i.typeId.toString(),
    statusName: statusName.get(i.statusId.toString()) ?? "?",
    statusCategory: i.statusCategory,
    priority: i.priority,
    storyPoints: i.storyPoints ?? null,
    assigneeId: i.assigneeId ? i.assigneeId.toString() : null,
    sprintId: i.sprintId ? i.sprintId.toString() : null,
    rank: i.rank ?? "",
    version: i.version,
  };
}

const byRank = (a: BacklogCard, b: BacklogCard) =>
  a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0;

const sumPoints = (cards: BacklogCard[]) =>
  cards.reduce((s, c) => s + (c.storyPoints ?? 0), 0);

/** ข้อมูลหน้า backlog: sprint (FUTURE/ACTIVE) + งานใน backlog เรียงตาม rank (US-006) */
export async function getBacklogView(
  projectKey: string,
  userId: string,
): Promise<BacklogView> {
  const { project, role } = await getProjectForUser(projectKey, userId);

  const statusName = new Map(
    project.workflow.statuses.map((s) => [s._id.toString(), s.name]),
  );
  const typeIcons: Record<string, string> = {};
  for (const t of project.issueTypes) {
    typeIcons[t._id.toString()] = t.icon ?? "•";
  }

  const issueTypes = project.issueTypes.map((t) => ({
    id: t._id.toString(),
    name: t.name,
    icon: t.icon,
  }));
  const members = await getMemberOptions(project);

  const [issues, sprints, sprintTotal] = await Promise.all([
    Issue.find({ projectId: project._id, deletedAt: null }).lean<IIssue[]>(),
    Sprint.find({ projectId: project._id, state: { $ne: "CLOSED" } })
      .sort({ createdAt: 1 })
      .lean<ISprint[]>(),
    Sprint.countDocuments({ projectId: project._id }),
  ]);

  const cards = issues.map((i) => toCard(i, statusName));
  const bySprint = new Map<string, BacklogCard[]>();
  const backlog: BacklogCard[] = [];
  for (const c of cards) {
    if (c.sprintId) {
      if (!bySprint.has(c.sprintId)) bySprint.set(c.sprintId, []);
      bySprint.get(c.sprintId)!.push(c);
    } else {
      backlog.push(c);
    }
  }
  backlog.sort(byRank);

  const sprintGroups: SprintGroup[] = sprints.map((s) => {
    const sc = (bySprint.get(s._id.toString()) ?? []).sort(byRank);
    return {
      _id: s._id.toString(),
      name: s.name,
      goal: s.goal ?? null,
      state: s.state,
      startDate: s.startDate ? s.startDate.toISOString() : null,
      endDate: s.endDate ? s.endDate.toISOString() : null,
      cards: sc,
      points: sumPoints(sc),
    };
  });

  return {
    projectKey: project.key,
    role,
    typeIcons,
    statusNames: Object.fromEntries(statusName),
    issueTypes,
    members,
    // ตัวแรกระดับ STANDARD (Story/Task) ไม่ใช่ตัวแรกสุดซึ่งมักเป็น Epic —
    // ใช้กติกาเดียวกับหน้าบอร์ด ไม่งั้น quick-add สองหน้าตั้งค่าเริ่มต้นคนละอย่าง
    defaultTypeId:
      (
        project.issueTypes.find((t) => t.level === ISSUE_LEVEL.STANDARD) ??
        project.issueTypes[0]
      )?._id.toString() ?? "",
    sprints: sprintGroups,
    backlog,
    backlogPoints: sumPoints(backlog),
    nextSprintName: `Sprint ${sprintTotal + 1}`,
  };
}

/** โหลด role ของ user ใน project ของ issue (สำหรับ guard) */
function memberRole(project: IProject, userId: string): ProjectRole | null {
  return (
    project.members.find((m) => m.userId.toString() === userId)?.role ?? null
  );
}

/**
 * ลากจัดลำดับ backlog / ย้าย issue เข้า-ออก sprint (FR-007,022).
 * client ส่ง rank ของเพื่อนบ้าน (prevRank/nextRank) → คำนวณ rank ใหม่ที่อยู่ตรงกลาง.
 * sprintId: undefined = ไม่เปลี่ยน, null = ย้ายไป backlog, string = ย้ายเข้า sprint.
 */
export async function moveIssue(
  issueKey: string,
  input: {
    prevRank?: string | null;
    nextRank?: string | null;
    sprintId?: string | null;
  },
  userId: string,
): Promise<IIssue> {
  const issue = await Issue.findOne({
    key: issueKey.toUpperCase(),
    deletedAt: null,
  }).lean<IIssue>();
  if (!issue) throw errors.notFound("ไม่พบงาน (issue) นี้");

  const project = await Project.findById(issue.projectId).lean<IProject>();
  if (!project) throw errors.notFound("ไม่พบโปรเจกต์ของงานนี้");

  const role = memberRole(project, userId);
  requirePermission(role, "backlog:rank");

  const set: Record<string, unknown> = {};
  // คิด rank ใหม่เฉพาะเมื่อมีการระบุเพื่อนบ้าน (drag จัดลำดับ) —
  // ย้าย sprint เฉย ๆ โดยไม่ส่ง neighbor จะคง rank เดิมไว้ (กัน rank ชนกันเป็น "m")
  if (input.prevRank !== undefined || input.nextRank !== undefined) {
    set.rank = rankBetween(input.prevRank ?? null, input.nextRank ?? null);
  }

  if (input.sprintId !== undefined) {
    if (input.sprintId === null) {
      set.sprintId = null;
    } else {
      if (!Types.ObjectId.isValid(input.sprintId)) {
        throw errors.validation("รหัส sprint ไม่ถูกต้อง", "sprintId");
      }
      const sprint = await Sprint.findOne({
        _id: input.sprintId,
        projectId: project._id,
      }).lean<ISprint>();
      if (!sprint)
        throw errors.unprocessable("ไม่พบ sprint ปลายทาง", "sprintId");
      if (sprint.state === "CLOSED") {
        throw errors.unprocessable(
          "ย้ายงานเข้า sprint ที่ปิดแล้วไม่ได้",
          "sprintId",
        );
      }
      set.sprintId = new Types.ObjectId(input.sprintId);
    }
  }

  await Issue.updateOne({ _id: issue._id }, { $set: set });
  const updated = await Issue.findById(issue._id).lean<IIssue>();
  return updated!;
}

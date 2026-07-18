import { Types, type ClientSession } from "mongoose";

import {
  Board,
  Issue,
  Project,
  Sprint,
  type IBoard,
  type IBoardColumn,
  type IIssue,
  type IProject,
  type ISprint,
  type IStatus,
  type ITransition,
} from "@/server/models";
import { STATUS_CATEGORIES, type StatusCategory } from "@/lib/constants";
import { normalizeWipLimit } from "@/lib/wip";
import { connectDB } from "@/server/db/connect";
import { errors } from "@/server/errors/AppError";
import { requireProjectPermission } from "@/server/auth/rbac";
import { getProjectForUser } from "./project.service";
import { buildDefaultBoardColumns } from "./project-defaults";

/** สร้าง board default ให้ project (เรียกตอนสร้าง project — T3.3) */
export async function createDefaultBoard(
  project: Pick<IProject, "_id" | "workflow">,
  boardType: "kanban" | "scrum" = "kanban",
  session?: ClientSession,
): Promise<void> {
  const columns = buildDefaultBoardColumns(project.workflow);
  await Board.create(
    [{ projectId: project._id, name: "Board", type: boardType, columns }],
    session ? { session } : undefined,
  );
}

/**
 * หา board ของ project — ถ้ายังไม่มี (project เก่า/seed) สร้าง default ให้อัตโนมัติ.
 * upsert กัน race ด้วย unique index projectId.
 */
async function getOrCreateBoard(
  project: Pick<IProject, "_id" | "workflow">,
): Promise<IBoard> {
  const existing = await Board.findOne({
    projectId: project._id,
  }).lean<IBoard>();
  if (existing) return existing;

  try {
    await createDefaultBoard(project);
  } catch (err) {
    // race: อีก request สร้างก่อน (unique projectId) → อ่านตัวที่มี
    if ((err as { code?: number }).code !== 11000) throw err;
  }
  const board = await Board.findOne({ projectId: project._id }).lean<IBoard>();
  return board!;
}

export interface BoardCard {
  _id: string;
  key: string;
  summary: string;
  typeId: string;
  statusId: string;
  statusCategory: string;
  priority: string;
  assigneeId: string | null;
  storyPoints: number | null;
  labels: string[];
  rank: string;
  version: number;
}

export interface BoardColumnView {
  _id: string;
  name: string;
  statusIds: string[];
  order: number;
  wipLimit: number | null;
  cards: BoardCard[];
}

/** ข้อมูล sprint ที่กำลัง active (เฉพาะบอร์ด scrum) — null ถ้าไม่มี */
export interface BoardSprintInfo {
  _id: string;
  name: string;
  goal: string | null;
  startDate: string | null;
  endDate: string | null;
}

export interface BoardView {
  boardId: string;
  projectKey: string;
  role: string;
  boardType: "kanban" | "scrum";
  /** sprint ที่ active (บอร์ด scrum เท่านั้น) — null = ยังไม่ได้เริ่ม sprint */
  activeSprint: BoardSprintInfo | null;
  columns: BoardColumnView[];
}

function toCard(i: IIssue): BoardCard {
  return {
    _id: i._id.toString(),
    key: i.key,
    summary: i.summary,
    typeId: i.typeId.toString(),
    statusId: i.statusId.toString(),
    statusCategory: i.statusCategory,
    priority: i.priority,
    assigneeId: i.assigneeId ? i.assigneeId.toString() : null,
    storyPoints: i.storyPoints ?? null,
    labels: i.labels ?? [],
    rank: i.rank ?? "",
    version: i.version,
  };
}

const byRank = (a: BoardCard, b: BoardCard) =>
  a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0;

/**
 * ข้อมูลบอร์ดพร้อมการ์ดจัดกลุ่มตามคอลัมน์ (T3.4).
 * การ์ดที่ status ไม่อยู่ในคอลัมน์ไหนเลย → ตกไปคอลัมน์แรก (กันหาย).
 */
export async function getBoardForProject(
  projectKey: string,
  userId: string,
): Promise<BoardView> {
  const { project, role } = await getProjectForUser(projectKey, userId);
  const board = await getOrCreateBoard(project);

  // บอร์ด scrum โชว์เฉพาะงานใน sprint ที่ active (BR-004: active ได้ทีละ 1 ต่อ board).
  // ยังไม่เริ่ม sprint → activeSprint = null และบอร์ดว่าง (ไปเริ่มที่ Backlog).
  let activeSprint: BoardSprintInfo | null = null;
  let issueFilter: Record<string, unknown> = {
    projectId: project._id,
    deletedAt: null,
  };
  if (board.type === "scrum") {
    const sprint = await Sprint.findOne({
      boardId: board._id,
      state: "ACTIVE",
    }).lean<ISprint>();
    if (sprint) {
      activeSprint = {
        _id: sprint._id.toString(),
        name: sprint.name,
        goal: sprint.goal ?? null,
        startDate: sprint.startDate ? sprint.startDate.toISOString() : null,
        endDate: sprint.endDate ? sprint.endDate.toISOString() : null,
      };
      issueFilter = { ...issueFilter, sprintId: sprint._id };
    } else {
      // ไม่มี sprint active → ไม่ต้องดึงงาน (บอร์ดว่าง)
      issueFilter = { ...issueFilter, _id: { $in: [] } };
    }
  }

  const issues = await Issue.find(issueFilter)
    .sort({ createdAt: 1 })
    .lean<IIssue[]>();

  // map statusId → columnId
  const columnByStatus = new Map<string, string>();
  for (const col of board.columns) {
    for (const sid of col.statusIds) {
      columnByStatus.set(sid.toString(), col._id.toString());
    }
  }
  const firstColumnId = board.columns[0]?._id.toString();

  const cardsByColumn = new Map<string, BoardCard[]>();
  for (const col of board.columns) cardsByColumn.set(col._id.toString(), []);
  for (const issue of issues) {
    const colId =
      columnByStatus.get(issue.statusId.toString()) ?? firstColumnId;
    if (!colId) continue;
    cardsByColumn.get(colId)!.push(toCard(issue));
  }

  const columns: BoardColumnView[] = [...board.columns]
    .sort((a, b) => a.order - b.order)
    .map((col) => ({
      _id: col._id.toString(),
      name: col.name,
      statusIds: col.statusIds.map((s) => s.toString()),
      order: col.order,
      wipLimit: col.wipLimit ?? null,
      // เรียงการ์ดในคอลัมน์ตาม rank (จัดลำดับด้วยการลากแบบ Jira)
      cards: (cardsByColumn.get(col._id.toString()) ?? []).sort(byRank),
    }));

  return {
    boardId: board._id.toString(),
    projectKey: project.key,
    role,
    boardType: board.type,
    activeSprint,
    columns,
  };
}

export { getOrCreateBoard };

/* ────────────────────────────────────────────────────────────────────────
 * จัดการคอลัมน์บนบอร์ด (เฟส 1) — ผูก 1:1 คอลัมน์ = สถานะ แบบ Jira team-managed.
 * ทุกฟังก์ชัน guard สิทธิ์ Manager+ (project:updateSettings) เหมือนตั้งค่าอื่น ๆ.
 * ──────────────────────────────────────────────────────────────────────── */

/** โหลด project + guard สิทธิ์แก้ตั้งค่า (Admin/Manager) */
async function loadForManage(
  projectKey: string,
  userId: string,
): Promise<IProject> {
  const { project } = await getProjectForUser(projectKey, userId);
  requireProjectPermission(
    project.members.map((m) => ({ userId: m.userId.toString(), role: m.role })),
    userId,
    "project:updateSettings",
  );
  return project;
}

/** ตรวจ + คืนชื่อคอลัมน์ที่ trim แล้ว (ห้ามว่าง/ยาวเกิน) */
function cleanColumnName(raw: unknown): string {
  const name = typeof raw === "string" ? raw.trim() : "";
  if (!name) throw errors.unprocessable("ชื่อคอลัมน์ห้ามว่าง", "name");
  if (name.length > 60)
    throw errors.unprocessable("ชื่อคอลัมน์ยาวเกินไป", "name");
  return name;
}

/**
 * เพิ่มคอลัมน์ใหม่ = เพิ่ม status (พร้อมหมวด) + transition ไป-กลับกับทุกสถานะเดิม
 * (BR-003 ให้ลากการ์ดเข้า/ออกได้) + เพิ่มคอลัมน์ที่ผูกสถานะนั้น.
 */
export async function addBoardColumn(
  projectKey: string,
  input: { name: unknown; category: unknown },
  userId: string,
): Promise<void> {
  const project = await loadForManage(projectKey, userId);
  const name = cleanColumnName(input.name);
  const category = input.category as StatusCategory;
  if (!STATUS_CATEGORIES.includes(category)) {
    throw errors.unprocessable("หมวดสถานะไม่ถูกต้อง", "category");
  }

  const board = await getOrCreateBoard(project);
  if (board.columns.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    throw errors.conflict("มีคอลัมน์ชื่อนี้อยู่แล้ว");
  }

  const statusId = new Types.ObjectId();
  const maxStatusOrder = project.workflow.statuses.reduce(
    (m, s) => Math.max(m, s.order),
    0,
  );
  const status: IStatus = {
    _id: statusId,
    name,
    category,
    order: maxStatusOrder + 1,
  };

  const newTransitions: ITransition[] = [];
  for (const s of project.workflow.statuses) {
    newTransitions.push({
      _id: new Types.ObjectId(),
      name: `→ ${status.name}`,
      fromStatusId: s._id,
      toStatusId: statusId,
    });
    newTransitions.push({
      _id: new Types.ObjectId(),
      name: `→ ${s.name}`,
      fromStatusId: statusId,
      toStatusId: s._id,
    });
  }

  const maxColOrder = board.columns.reduce((m, c) => Math.max(m, c.order), 0);
  const column: IBoardColumn = {
    _id: new Types.ObjectId(),
    name,
    statusIds: [statusId],
    order: maxColOrder + 1,
  };

  await connectDB();
  await Project.updateOne(
    { _id: project._id },
    {
      $push: {
        "workflow.statuses": status,
        "workflow.transitions": { $each: newTransitions },
      },
    },
  );
  await Board.updateOne(
    { projectId: project._id },
    { $push: { columns: column } },
  );
}

/** เปลี่ยนชื่อคอลัมน์ + ชื่อสถานะที่ผูกอยู่ (1:1) */
export async function renameBoardColumn(
  projectKey: string,
  columnId: string,
  rawName: unknown,
  userId: string,
): Promise<void> {
  const project = await loadForManage(projectKey, userId);
  const name = cleanColumnName(rawName);
  const board = await getOrCreateBoard(project);
  const col = board.columns.find((c) => c._id.toString() === columnId);
  if (!col) throw errors.notFound("ไม่พบคอลัมน์ที่ต้องการแก้");
  if (
    board.columns.some(
      (c) =>
        c._id.toString() !== columnId &&
        c.name.toLowerCase() === name.toLowerCase(),
    )
  ) {
    throw errors.conflict("มีคอลัมน์ชื่อนี้อยู่แล้ว");
  }

  await connectDB();
  await Board.updateOne(
    { projectId: project._id, "columns._id": new Types.ObjectId(columnId) },
    { $set: { "columns.$.name": name } },
  );
  if (col.statusIds.length > 0) {
    await Project.bulkWrite(
      col.statusIds.map((sid) => ({
        updateOne: {
          filter: { _id: project._id, "workflow.statuses._id": sid },
          update: { $set: { "workflow.statuses.$.name": name } },
        },
      })),
    );
  }
}

/**
 * ลบคอลัมน์ + สถานะ + transition ที่อ้างสถานะนั้น.
 * บล็อกถ้ายังมีการ์ดในคอลัมน์ หรือเหลือคอลัมน์เดียว (พฤติกรรม Jira).
 */
export async function deleteBoardColumn(
  projectKey: string,
  columnId: string,
  userId: string,
): Promise<void> {
  const project = await loadForManage(projectKey, userId);
  const board = await getOrCreateBoard(project);
  if (board.columns.length <= 1) {
    throw errors.unprocessable("ต้องเหลืออย่างน้อย 1 คอลัมน์");
  }
  const col = board.columns.find((c) => c._id.toString() === columnId);
  if (!col) throw errors.notFound("ไม่พบคอลัมน์ที่ต้องการลบ");

  await connectDB();
  const cardCount = await Issue.countDocuments({
    projectId: project._id,
    deletedAt: null,
    statusId: { $in: col.statusIds },
  });
  if (cardCount > 0) {
    throw errors.unprocessable(
      `คอลัมน์นี้มี ${cardCount} งานอยู่ — ย้ายการ์ดออกก่อนจึงจะลบได้`,
    );
  }

  await Board.updateOne(
    { projectId: project._id },
    { $pull: { columns: { _id: new Types.ObjectId(columnId) } } },
  );
  await Project.updateOne(
    { _id: project._id },
    {
      $pull: {
        "workflow.statuses": { _id: { $in: col.statusIds } },
        "workflow.transitions": {
          $or: [
            { fromStatusId: { $in: col.statusIds } },
            { toStatusId: { $in: col.statusIds } },
          ],
        },
      },
    },
  );
}

/** สลับลำดับคอลัมน์กับเพื่อนบ้าน (ซ้าย/ขวา) */
export async function moveBoardColumn(
  projectKey: string,
  columnId: string,
  direction: "left" | "right",
  userId: string,
): Promise<void> {
  const project = await loadForManage(projectKey, userId);
  const board = await getOrCreateBoard(project);
  const sorted = [...board.columns].sort((a, b) => a.order - b.order);
  const idx = sorted.findIndex((c) => c._id.toString() === columnId);
  if (idx === -1) throw errors.notFound("ไม่พบคอลัมน์ที่ต้องการย้าย");
  const swapWith = direction === "left" ? idx - 1 : idx + 1;
  if (swapWith < 0 || swapWith >= sorted.length) return; // สุดขอบแล้ว

  const a = sorted[idx];
  const b = sorted[swapWith];
  await connectDB();
  await Board.bulkWrite([
    {
      updateOne: {
        filter: { projectId: project._id, "columns._id": a._id },
        update: { $set: { "columns.$.order": b.order } },
      },
    },
    {
      updateOne: {
        filter: { projectId: project._id, "columns._id": b._id },
        update: { $set: { "columns.$.order": a.order } },
      },
    },
  ]);
}

/**
 * ตั้ง/ล้าง WIP limit ต่อคอลัมน์ (เตือนอย่างเดียว — ไม่บล็อกการลากการ์ด).
 * limit จำนวนเต็มบวก → เก็บ; null/≤0/ไม่ใช่จำนวนเต็ม → ล้าง (ไม่จำกัด).
 */
export async function setBoardColumnWipLimit(
  projectKey: string,
  columnId: string,
  limit: number | null,
  userId: string,
): Promise<void> {
  const project = await loadForManage(projectKey, userId);
  const board = await getOrCreateBoard(project);
  const col = board.columns.find((c) => c._id.toString() === columnId);
  if (!col) throw errors.notFound("ไม่พบคอลัมน์ที่ต้องการตั้งลิมิต");

  const normalized = normalizeWipLimit(limit);
  await connectDB();
  await Board.updateOne(
    { projectId: project._id, "columns._id": new Types.ObjectId(columnId) },
    normalized != null
      ? { $set: { "columns.$.wipLimit": normalized } }
      : { $unset: { "columns.$.wipLimit": "" } },
  );
}

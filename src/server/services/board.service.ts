import { type ClientSession } from "mongoose";

import {
  Board,
  Issue,
  type IBoard,
  type IIssue,
  type IProject,
} from "@/server/models";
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
  version: number;
}

export interface BoardColumnView {
  _id: string;
  name: string;
  statusIds: string[];
  order: number;
  cards: BoardCard[];
}

export interface BoardView {
  boardId: string;
  projectKey: string;
  role: string;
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
    version: i.version,
  };
}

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

  const issues = await Issue.find({
    projectId: project._id,
    deletedAt: null,
  })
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
      cards: cardsByColumn.get(col._id.toString()) ?? [],
    }));

  return {
    boardId: board._id.toString(),
    projectKey: project.key,
    role,
    columns,
  };
}

export { getOrCreateBoard };

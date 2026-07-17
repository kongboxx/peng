import { Types } from "mongoose";

import { ISSUE_LEVEL, type StatusCategory } from "@/lib/constants";
import {
  DEFAULT_TEMPLATE_ID,
  type ProjectTemplateId,
} from "@/lib/project-templates";
import type { IWorkflow, IIssueType, IBoardColumn } from "@/server/models";

/** นิยามสถานะแบบย่อ (ยังไม่มี _id) — ใช้ build workflow ตามเทมเพลต */
interface StatusDef {
  name: string;
  category: StatusCategory;
}

/** สร้าง workflow จากรายการสถานะ: initial → status แรก + สลับไปมาได้ทุกคู่ (BR-003) */
function buildWorkflow(defs: StatusDef[]): IWorkflow {
  const statuses: IWorkflow["statuses"] = defs.map((d, i) => ({
    _id: new Types.ObjectId(),
    name: d.name,
    category: d.category,
    order: i + 1,
  }));

  const transitions: IWorkflow["transitions"] = [
    // initial: สร้าง issue → สถานะแรก
    {
      _id: new Types.ObjectId(),
      name: "สร้าง",
      fromStatusId: null,
      toStatusId: statuses[0]._id,
    },
  ];

  // ไป-กลับได้ทุกคู่ (MVP ให้ยืดหยุ่น)
  for (const from of statuses) {
    for (const to of statuses) {
      if (from._id.equals(to._id)) continue;
      transitions.push({
        _id: new Types.ObjectId(),
        name: `→ ${to.name}`,
        fromStatusId: from._id,
        toStatusId: to._id,
      });
    }
  }

  return { statuses, transitions };
}

/** master list ของ issue type — เทมเพลตหยิบไปใช้ตามชื่อ */
const ISSUE_TYPE_LIBRARY: Record<string, Omit<IIssueType, "_id">> = {
  Epic: { name: "Epic", level: ISSUE_LEVEL.EPIC, icon: "🎯" },
  Story: { name: "Story", level: ISSUE_LEVEL.STANDARD, icon: "📗" },
  Task: { name: "Task", level: ISSUE_LEVEL.STANDARD, icon: "✅" },
  Bug: { name: "Bug", level: ISSUE_LEVEL.STANDARD, icon: "🐞" },
  Subtask: { name: "Subtask", level: ISSUE_LEVEL.SUBTASK, icon: "🔧" },
};

function buildIssueTypes(names: string[]): IIssueType[] {
  return names.map((n) => ({
    _id: new Types.ObjectId(),
    ...ISSUE_TYPE_LIBRARY[n],
  }));
}

interface TemplateSeed {
  statuses: StatusDef[];
  issueTypeNames: string[];
  boardType: "kanban" | "scrum";
}

const TEMPLATE_SEEDS: Record<ProjectTemplateId, TemplateSeed> = {
  kanban: {
    statuses: [
      { name: "To Do", category: "TODO" },
      { name: "In Progress", category: "IN_PROGRESS" },
      { name: "Done", category: "DONE" },
    ],
    issueTypeNames: ["Epic", "Story", "Task", "Bug", "Subtask"],
    boardType: "kanban",
  },
  scrum: {
    statuses: [
      { name: "To Do", category: "TODO" },
      { name: "In Progress", category: "IN_PROGRESS" },
      { name: "In Review", category: "IN_PROGRESS" },
      { name: "Done", category: "DONE" },
    ],
    issueTypeNames: ["Epic", "Story", "Task", "Bug", "Subtask"],
    boardType: "scrum",
  },
  bug: {
    statuses: [
      { name: "Open", category: "TODO" },
      { name: "In Progress", category: "IN_PROGRESS" },
      { name: "Resolved", category: "DONE" },
      { name: "Closed", category: "DONE" },
    ],
    issueTypeNames: ["Bug", "Task", "Subtask"],
    boardType: "kanban",
  },
};

export interface ProjectConfig {
  workflow: IWorkflow;
  issueTypes: IIssueType[];
  boardType: "kanban" | "scrum";
}

/** config เริ่มต้นของโปรเจกต์ตามเทมเพลต (default = kanban) */
export function buildProjectConfig(
  templateId: ProjectTemplateId = DEFAULT_TEMPLATE_ID,
): ProjectConfig {
  const seed =
    TEMPLATE_SEEDS[templateId] ?? TEMPLATE_SEEDS[DEFAULT_TEMPLATE_ID];
  return {
    workflow: buildWorkflow(seed.statuses),
    issueTypes: buildIssueTypes(seed.issueTypeNames),
    boardType: seed.boardType,
  };
}

/** เดิม: workflow default (kanban) — คงไว้เพื่อ backward-compat + unit test */
export function buildDefaultWorkflow(): IWorkflow {
  return buildProjectConfig("kanban").workflow;
}

/**
 * board default = 1 คอลัมน์ต่อ 1 status (เรียงตาม order ของ workflow) — FR-006.
 */
export function buildDefaultBoardColumns(workflow: IWorkflow): IBoardColumn[] {
  return [...workflow.statuses]
    .sort((a, b) => a.order - b.order)
    .map((s, i) => ({
      _id: new Types.ObjectId(),
      name: s.name,
      statusIds: [s._id],
      order: i + 1,
    }));
}

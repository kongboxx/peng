import { Types } from "mongoose";

import { ISSUE_LEVEL } from "@/lib/constants";
import type { IWorkflow, IIssueType, IBoardColumn } from "@/server/models";

/**
 * ค่า default ของโปรเจกต์ใหม่ (spec D3) — สร้าง ObjectId ใหม่ทุกครั้งที่เรียก
 * เพื่อ embed ลง project แต่ละอัน (1 project = 1 workflow, MVP).
 */
export function buildDefaultWorkflow(): IWorkflow {
  const todo = new Types.ObjectId();
  const inProgress = new Types.ObjectId();
  const done = new Types.ObjectId();

  const statuses: IWorkflow["statuses"] = [
    { _id: todo, name: "To Do", category: "TODO", order: 1 },
    { _id: inProgress, name: "In Progress", category: "IN_PROGRESS", order: 2 },
    { _id: done, name: "Done", category: "DONE", order: 3 },
  ];

  const transitions: IWorkflow["transitions"] = [
    // initial: สร้าง issue → To Do
    {
      _id: new Types.ObjectId(),
      name: "สร้าง",
      fromStatusId: null,
      toStatusId: todo,
    },
  ];

  // ไป-กลับได้ทุกคู่ (BR-003 สร้างเป็นคู่) — MVP ให้ยืดหยุ่น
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

export function buildDefaultIssueTypes(): IIssueType[] {
  return [
    {
      _id: new Types.ObjectId(),
      name: "Epic",
      level: ISSUE_LEVEL.EPIC,
      icon: "🎯",
    },
    {
      _id: new Types.ObjectId(),
      name: "Story",
      level: ISSUE_LEVEL.STANDARD,
      icon: "📗",
    },
    {
      _id: new Types.ObjectId(),
      name: "Task",
      level: ISSUE_LEVEL.STANDARD,
      icon: "✅",
    },
    {
      _id: new Types.ObjectId(),
      name: "Bug",
      level: ISSUE_LEVEL.STANDARD,
      icon: "🐞",
    },
    {
      _id: new Types.ObjectId(),
      name: "Subtask",
      level: ISSUE_LEVEL.SUBTASK,
      icon: "🔧",
    },
  ];
}

export function buildDefaultProjectConfig() {
  return {
    workflow: buildDefaultWorkflow(),
    issueTypes: buildDefaultIssueTypes(),
  };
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

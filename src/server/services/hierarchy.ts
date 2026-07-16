import { ISSUE_LEVEL } from "@/lib/constants";

/**
 * กติกาลำดับชั้น issue (BR-002 / US-002) — แยกเป็น pure function เพื่อ test ง่าย.
 * childLevel/parentLevel: 3=Epic, 2=Story/Task/Bug, 1=Subtask (parentLevel=null = ไม่มี parent)
 */
export type HierarchyViolation =
  "epic-no-parent" | "subtask-needs-parent" | "bad-level" | null;

export function checkHierarchy(
  childLevel: number,
  parentLevel: number | null,
): HierarchyViolation {
  if (childLevel === ISSUE_LEVEL.EPIC) {
    return parentLevel !== null ? "epic-no-parent" : null;
  }
  if (childLevel === ISSUE_LEVEL.SUBTASK && parentLevel === null) {
    return "subtask-needs-parent";
  }
  if (parentLevel === null) return null; // Story/Task/Bug ไม่มี parent = ได้
  // parent ต้องสูงกว่า child หนึ่งชั้นพอดี → subtask (1) เป็น parent ใครไม่ได้
  if (parentLevel !== childLevel + 1) return "bad-level";
  return null;
}

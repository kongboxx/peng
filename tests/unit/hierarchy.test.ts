import { describe, it, expect } from "vitest";
import { checkHierarchy } from "@/server/services/hierarchy";
import { ISSUE_LEVEL } from "@/lib/constants";

const { EPIC, STANDARD, SUBTASK } = ISSUE_LEVEL;

describe("checkHierarchy (BR-002 / US-002)", () => {
  it("Epic ห้ามมี parent", () => {
    expect(checkHierarchy(EPIC, null)).toBeNull();
    expect(checkHierarchy(EPIC, STANDARD)).toBe("epic-no-parent");
  });

  it("Story/Task/Bug: parent เป็น Epic หรือไม่มีก็ได้", () => {
    expect(checkHierarchy(STANDARD, null)).toBeNull();
    expect(checkHierarchy(STANDARD, EPIC)).toBeNull();
    expect(checkHierarchy(STANDARD, STANDARD)).toBe("bad-level");
  });

  it("Subtask ต้องมี parent เป็น Story/Task/Bug", () => {
    expect(checkHierarchy(SUBTASK, null)).toBe("subtask-needs-parent");
    expect(checkHierarchy(SUBTASK, STANDARD)).toBeNull();
    expect(checkHierarchy(SUBTASK, EPIC)).toBe("bad-level");
  });

  it("Subtask เป็น parent ของใครไม่ได้ (leaf เสมอ)", () => {
    // ถ้ามีคนพยายามให้ child ชี้ parent ที่เป็น subtask (level 1)
    expect(checkHierarchy(STANDARD, SUBTASK)).toBe("bad-level");
    expect(checkHierarchy(SUBTASK, SUBTASK)).toBe("bad-level");
  });
});

import { describe, it, expect } from "vitest";
import { buildDefaultBoardColumns } from "@/server/services/project-defaults";
import { buildDefaultWorkflow } from "@/server/services/project-defaults";

describe("buildDefaultBoardColumns (T3.3)", () => {
  it("สร้าง 1 คอลัมน์ต่อ 1 status เรียงตาม order", () => {
    const wf = buildDefaultWorkflow();
    const cols = buildDefaultBoardColumns(wf);

    expect(cols).toHaveLength(wf.statuses.length);
    expect(cols.map((c) => c.name)).toEqual(["To Do", "In Progress", "Done"]);
    expect(cols.map((c) => c.order)).toEqual([1, 2, 3]);
  });

  it("แต่ละคอลัมน์ map ไปยัง status._id ที่ถูกต้อง (คอลัมน์ละ 1 status)", () => {
    const wf = buildDefaultWorkflow();
    const cols = buildDefaultBoardColumns(wf);

    for (const col of cols) {
      expect(col.statusIds).toHaveLength(1);
      const st = wf.statuses.find((s) => s._id.equals(col.statusIds[0]));
      expect(st?.name).toBe(col.name);
    }
  });

  it("เรียงคอลัมน์ตาม order แม้ status input สลับลำดับ", () => {
    const wf = buildDefaultWorkflow();
    // สลับลำดับ statuses ใน input
    wf.statuses = [...wf.statuses].reverse();
    const cols = buildDefaultBoardColumns(wf);
    expect(cols.map((c) => c.name)).toEqual(["To Do", "In Progress", "Done"]);
  });
});

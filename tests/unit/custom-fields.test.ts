import { describe, it, expect } from "vitest";
import { isAppError } from "@/server/errors/AppError";
import {
  validateCustomFields,
  formatCustomFieldValue,
  type CustomFieldDefLike,
} from "@/server/services/custom-fields";

const textDef: CustomFieldDefLike = {
  _id: "t1",
  name: "หมายเหตุ",
  type: "text",
  required: false,
  options: [],
};
const reqText: CustomFieldDefLike = { ...textDef, _id: "t2", required: true };
const numDef: CustomFieldDefLike = {
  _id: "n1",
  name: "งบ",
  type: "number",
  required: false,
  options: [],
};
const checkDef: CustomFieldDefLike = {
  _id: "c1",
  name: "เร่งด่วน",
  type: "checkbox",
  required: false,
  options: [],
};
const dateDef: CustomFieldDefLike = {
  _id: "d1",
  name: "เดดไลน์",
  type: "date",
  required: false,
  options: [],
};
const selDef: CustomFieldDefLike = {
  _id: "s1",
  name: "ทีม",
  type: "select",
  required: false,
  options: [
    { _id: "o1", label: "หน้าบ้าน" },
    { _id: "o2", label: "หลังบ้าน" },
  ],
};
const multiDef: CustomFieldDefLike = {
  ...selDef,
  _id: "m1",
  type: "multiselect",
};

describe("validateCustomFields", () => {
  it("normalizes each type", () => {
    const out = validateCustomFields(
      [textDef, numDef, checkDef, dateDef, selDef, multiDef],
      {
        t1: "  hi  ",
        n1: "42",
        c1: "true",
        d1: "2026-07-17",
        s1: "o2",
        m1: ["o1", "o2", "o1"],
      },
      { partial: false },
    );
    expect(out.t1).toBe("hi");
    expect(out.n1).toBe(42);
    expect(out.c1).toBe(true);
    expect(out.d1).toBeInstanceOf(Date);
    expect(out.s1).toBe("o2");
    expect(out.m1).toEqual(["o1", "o2"]); // deduped
  });

  it("enforces required on create", () => {
    try {
      validateCustomFields([reqText], {}, { partial: false });
      throw new Error("should have thrown");
    } catch (err) {
      expect(isAppError(err)).toBe(true);
      if (isAppError(err)) expect(err.field).toBe("customFields.t2");
    }
  });

  it("enforces required on create when value is whitespace-only", () => {
    try {
      validateCustomFields([reqText], { t2: "   " }, { partial: false });
      throw new Error("should have thrown");
    } catch (err) {
      expect(isAppError(err)).toBe(true);
      if (isAppError(err)) expect(err.field).toBe("customFields.t2");
    }
  });

  it("skips omitted fields on partial update", () => {
    const out = validateCustomFields([reqText], {}, { partial: true });
    expect(out).toEqual({});
  });

  it("clears non-required field to null on partial update", () => {
    const out = validateCustomFields([textDef], { t1: "" }, { partial: true });
    expect(out).toEqual({ t1: null });
  });

  it("rejects an unknown select option", () => {
    expect(() =>
      validateCustomFields([selDef], { s1: "nope" }, { partial: false }),
    ).toThrow();
  });

  it("strips keys with no matching def", () => {
    const out = validateCustomFields(
      [textDef],
      { t1: "keep", zzz: "drop" },
      { partial: false },
    );
    expect(out).toEqual({ t1: "keep" });
  });

  it("rejects a non-numeric number", () => {
    expect(() =>
      validateCustomFields([numDef], { n1: "abc" }, { partial: false }),
    ).toThrow();
  });
});

describe("formatCustomFieldValue", () => {
  it("maps option id to label", () => {
    expect(formatCustomFieldValue(selDef, "o1")).toBe("หน้าบ้าน");
    expect(formatCustomFieldValue(multiDef, ["o1", "o2"])).toBe(
      "หน้าบ้าน, หลังบ้าน",
    );
  });
  it("formats checkbox and empty", () => {
    expect(formatCustomFieldValue(checkDef, false)).toBe("ไม่ใช่");
    expect(formatCustomFieldValue(textDef, "")).toBeNull();
  });
  it("formats date value as YYYY-MM-DD", () => {
    expect(formatCustomFieldValue(dateDef, "2026-07-17")).toBe("2026-07-17");
  });
});

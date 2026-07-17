import { Types } from "mongoose";

import { connectDB } from "@/server/db/connect";
import { Project, type ICustomFieldDef } from "@/server/models";
import { errors } from "@/server/errors/AppError";
import { requireProjectPermission } from "@/server/auth/rbac";
import {
  addCustomFieldSchema,
  updateCustomFieldSchema,
} from "@/server/validation/custom-field.schema";
import { getProjectForUser } from "./project.service";

const SELECTABLE = new Set(["select", "multiselect"]);

/** โหลด project + guard สิทธิ์แก้ตั้งค่า (Admin/Manager) */
async function loadForManage(projectKey: string, userId: string) {
  const { project } = await getProjectForUser(projectKey, userId);
  requireProjectPermission(
    project.members.map((m) => ({ userId: m.userId.toString(), role: m.role })),
    userId,
    "project:updateSettings",
  );
  return project;
}

/** เพิ่มฟิลด์กำหนดเองใหม่ (Manager+) */
export async function addCustomField(
  projectKey: string,
  input: unknown,
  userId: string,
): Promise<ICustomFieldDef> {
  const data = addCustomFieldSchema.parse(input);
  const project = await loadForManage(projectKey, userId);

  if (SELECTABLE.has(data.type) && data.options.length === 0) {
    throw errors.unprocessable(
      "ฟิลด์แบบตัวเลือกต้องมีอย่างน้อย 1 ตัวเลือก",
      "options",
    );
  }

  const maxOrder = (project.customFields ?? []).reduce(
    (m, f) => Math.max(m, f.order),
    -1,
  );
  const def: ICustomFieldDef = {
    _id: new Types.ObjectId(),
    name: data.name,
    type: data.type,
    required: data.required,
    options: SELECTABLE.has(data.type)
      ? data.options.map((o) => ({ _id: new Types.ObjectId(), label: o.label }))
      : [],
    order: maxOrder + 1,
  };

  await connectDB();
  await Project.updateOne(
    { _id: project._id },
    { $push: { customFields: def } },
  );
  return def;
}

/** แก้ฟิลด์ (name/required/options เท่านั้น — type เปลี่ยนไม่ได้) */
export async function updateCustomField(
  projectKey: string,
  fieldId: string,
  input: unknown,
  userId: string,
): Promise<void> {
  const data = updateCustomFieldSchema.parse(input);
  const project = await loadForManage(projectKey, userId);

  const def = (project.customFields ?? []).find(
    (f) => f._id.toString() === fieldId,
  );
  if (!def) throw errors.notFound("ไม่พบฟิลด์ที่ต้องการแก้");

  const set: Record<string, unknown> = {};
  if (data.name !== undefined) set["customFields.$.name"] = data.name;
  if (data.required !== undefined)
    set["customFields.$.required"] = data.required;

  if (data.options !== undefined && SELECTABLE.has(def.type)) {
    if (data.options.length === 0) {
      throw errors.unprocessable(
        "ฟิลด์แบบตัวเลือกต้องมีอย่างน้อย 1 ตัวเลือก",
        "options",
      );
    }
    // ตัวเดิมเก็บ _id ไว้ (rename ปลอดภัย), ตัวใหม่ออก id ให้
    set["customFields.$.options"] = data.options.map((o) => ({
      _id: o._id ? new Types.ObjectId(o._id) : new Types.ObjectId(),
      label: o.label,
    }));
  }

  if (Object.keys(set).length === 0) return;

  await connectDB();
  await Project.updateOne(
    { _id: project._id, "customFields._id": new Types.ObjectId(fieldId) },
    { $set: set },
  );
}

/** ลบฟิลด์ — ค่าที่กรอกไว้ใน issue กลายเป็น orphan (อ่านข้ามภายหลัง) */
export async function deleteCustomField(
  projectKey: string,
  fieldId: string,
  userId: string,
): Promise<void> {
  const project = await loadForManage(projectKey, userId);
  await connectDB();
  await Project.updateOne(
    { _id: project._id },
    { $pull: { customFields: { _id: new Types.ObjectId(fieldId) } } },
  );
}

/** สลับลำดับกับเพื่อนบ้าน (up/down) */
export async function reorderCustomField(
  projectKey: string,
  fieldId: string,
  direction: "up" | "down",
  userId: string,
): Promise<void> {
  const project = await loadForManage(projectKey, userId);
  const sorted = [...(project.customFields ?? [])].sort(
    (a, b) => a.order - b.order,
  );
  const idx = sorted.findIndex((f) => f._id.toString() === fieldId);
  if (idx === -1) throw errors.notFound("ไม่พบฟิลด์ที่ต้องการย้าย");
  const swapWith = direction === "up" ? idx - 1 : idx + 1;
  if (swapWith < 0 || swapWith >= sorted.length) return; // สุดขอบแล้ว

  const a = sorted[idx];
  const b = sorted[swapWith];
  await connectDB();
  await Project.bulkWrite([
    {
      updateOne: {
        filter: { _id: project._id, "customFields._id": a._id },
        update: { $set: { "customFields.$.order": b.order } },
      },
    },
    {
      updateOne: {
        filter: { _id: project._id, "customFields._id": b._id },
        update: { $set: { "customFields.$.order": a.order } },
      },
    },
  ]);
}

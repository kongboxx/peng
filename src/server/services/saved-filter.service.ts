import { Types } from "mongoose";

import { connectDB } from "@/server/db/connect";
import { SavedFilter, type ISavedFilter } from "@/server/models";
import { errors } from "@/server/errors/AppError";
import { createSavedFilterSchema } from "@/server/validation/saved-filter.schema";
import { getProjectForUser } from "./project.service";

/** เงื่อนไขตัวกรองบอร์ด (ตรง state ฝั่ง client ของ BoardClient) */
export interface BoardFilterCriteria {
  text: string;
  assignee: string[];
  type: string[];
  label: string[];
  priority: string[];
}

/** มุมมองตัวกรองที่บันทึกไว้ (ส่งให้ client) */
export interface SavedFilterView {
  id: string;
  name: string;
  criteria: BoardFilterCriteria;
}

function toView(f: ISavedFilter): SavedFilterView {
  return {
    id: f._id.toString(),
    name: f.name,
    criteria: {
      text: f.criteria.text ?? "",
      assignee: f.criteria.assignee ?? [],
      type: f.criteria.type ?? [],
      label: f.criteria.label ?? [],
      priority: f.criteria.priority ?? [],
    },
  };
}

/** ตัวกรองที่ผู้ใช้บันทึกไว้ในโปรเจกต์นี้ (ส่วนตัว) — เรียงตามชื่อ */
export async function listSavedFilters(
  projectKey: string,
  userId: string,
): Promise<SavedFilterView[]> {
  const { project } = await getProjectForUser(projectKey, userId);
  const filters = await SavedFilter.find({
    userId: new Types.ObjectId(userId),
    projectId: project._id,
  })
    .sort({ name: 1 })
    .lean<ISavedFilter[]>();
  return filters.map(toView);
}

/** บันทึกตัวกรองใหม่ให้ผู้ใช้ (ชื่อซ้ำในโปรเจกต์เดิม → 409) */
export async function createSavedFilter(
  projectKey: string,
  input: unknown,
  userId: string,
): Promise<SavedFilterView> {
  const data = createSavedFilterSchema.parse(input);
  const { project } = await getProjectForUser(projectKey, userId);

  try {
    const filter = await SavedFilter.create({
      userId: new Types.ObjectId(userId),
      projectId: project._id,
      name: data.name,
      criteria: data.criteria,
    });
    return toView(filter.toObject());
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      throw errors.conflict("มีตัวกรองชื่อนี้อยู่แล้ว");
    }
    throw err;
  }
}

/** ลบตัวกรองที่บันทึกไว้ — เฉพาะเจ้าของเท่านั้น */
export async function deleteSavedFilter(
  filterId: string,
  userId: string,
): Promise<void> {
  if (!Types.ObjectId.isValid(filterId)) {
    throw errors.validation("รหัสตัวกรองไม่ถูกต้อง", "filterId");
  }
  await connectDB();
  const res = await SavedFilter.deleteOne({
    _id: new Types.ObjectId(filterId),
    userId: new Types.ObjectId(userId),
  });
  if (res.deletedCount === 0) {
    throw errors.notFound("ไม่พบตัวกรองนี้ (หรือไม่ใช่ของคุณ)");
  }
}

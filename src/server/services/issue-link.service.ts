import { Types } from "mongoose";

import { connectDB } from "@/server/db/connect";
import {
  Issue,
  IssueLink,
  type IIssue,
  type IIssueLink,
  type IProject,
} from "@/server/models";
import { errors } from "@/server/errors/AppError";
import { requirePermission } from "@/server/auth/rbac";
import {
  LINK_TYPES,
  LINK_RELATIONSHIPS,
  type LinkType,
  type LinkRelationship,
} from "@/lib/constants";
import { getProjectForUser } from "./project.service";
import { getIssueForUser } from "./issue.service";

/** ลิงก์หนึ่งเส้นในมุมมองของงานปัจจุบัน (label = ความสัมพันธ์ที่งานนี้เห็น) */
export interface IssueLinkView {
  id: string;
  type: LinkType;
  /** งานปัจจุบันเป็นต้นทาง (outward) หรือปลายทาง (inward) ของลิงก์ */
  direction: "outward" | "inward";
  /** ป้ายความสัมพันธ์ตามฝั่งที่ดู เช่น "บล็อก" / "ถูกบล็อกโดย" */
  label: string;
  /** งาน "อีกฝั่ง" ของลิงก์ */
  key: string;
  summary: string;
  typeIcon: string;
  statusName: string;
  done: boolean;
}

/** ลำดับการแสดงกลุ่ม label (คงที่ เพื่อจัดกลุ่มบน UI ให้สม่ำเสมอ) */
const TYPE_ORDER: Record<LinkType, number> = {
  blocks: 0,
  relates: 1,
  duplicates: 2,
};

/** map issue → ข้อมูลย่อสำหรับแถวลิงก์ (icon/status จาก config ของ project) */
function issueBrief(issue: IIssue, project: IProject) {
  const type = project.issueTypes.find(
    (t) => t._id.toString() === issue.typeId.toString(),
  );
  const status = project.workflow.statuses.find(
    (s) => s._id.toString() === issue.statusId.toString(),
  );
  return {
    key: issue.key,
    summary: issue.summary,
    typeIcon: type?.icon ?? "•",
    statusName: status?.name ?? "",
    done: issue.statusCategory === "DONE",
  };
}

/**
 * ลิงก์ทั้งหมดของงานหนึ่ง (ทั้งฝั่ง source และ target) เรียงตามชนิด→ทิศ→key.
 * project โหลดมาแล้วจากหน้า (ใช้ config เดียวกันเพราะบังคับลิงก์ในโปรเจกต์เดียวกัน).
 */
export async function listLinksForIssue(
  issue: IIssue,
  project: IProject,
): Promise<IssueLinkView[]> {
  await connectDB();
  const links = await IssueLink.find({
    $or: [{ sourceId: issue._id }, { targetId: issue._id }],
  }).lean<IIssueLink[]>();
  if (links.length === 0) return [];

  // โหลดงาน "อีกฝั่ง" ทั้งหมดครั้งเดียว (ยังไม่ถูกลบ)
  const otherIds = links.map((l) =>
    l.sourceId.equals(issue._id) ? l.targetId : l.sourceId,
  );
  const others = await Issue.find({
    _id: { $in: otherIds },
    deletedAt: null,
  }).lean<IIssue[]>();
  const byId = new Map(others.map((o) => [o._id.toString(), o]));

  const views: IssueLinkView[] = [];
  for (const l of links) {
    const outward = l.sourceId.equals(issue._id);
    const otherId = (outward ? l.targetId : l.sourceId).toString();
    const other = byId.get(otherId);
    if (!other) continue; // อีกฝั่งถูกลบไปแล้ว → ซ่อนลิงก์
    views.push({
      id: l._id.toString(),
      type: l.type,
      direction: outward ? "outward" : "inward",
      label: outward ? LINK_TYPES[l.type].outward : LINK_TYPES[l.type].inward,
      ...issueBrief(other, project),
    });
  }

  views.sort(
    (a, b) =>
      TYPE_ORDER[a.type] - TYPE_ORDER[b.type] ||
      a.direction.localeCompare(b.direction) ||
      a.key.localeCompare(b.key, undefined, { numeric: true }),
  );
  return views;
}

/** ตัวเลือกงานปลายทางสำหรับ typeahead — ในโปรเจกต์เดียวกัน, ตัดตัวเอง + ที่ลิงก์แล้ว */
export interface LinkTargetOption {
  key: string;
  summary: string;
  typeIcon: string;
}

export async function searchLinkTargets(
  projectKey: string,
  sourceKey: string,
  query: string,
  userId: string,
  limit = 8,
): Promise<LinkTargetOption[]> {
  const q = query.trim();
  const { project } = await getProjectForUser(projectKey, userId);

  const source = await Issue.findOne({
    key: sourceKey.toUpperCase(),
    projectId: project._id,
    deletedAt: null,
  })
    .select("_id")
    .lean<{ _id: Types.ObjectId }>();
  if (!source) throw errors.notFound("ไม่พบงานต้นทาง");

  // งานที่ลิงก์กับ source อยู่แล้ว (กันเสนอซ้ำ)
  const existing = await IssueLink.find({
    $or: [{ sourceId: source._id }, { targetId: source._id }],
  })
    .select("sourceId targetId")
    .lean<Pick<IIssueLink, "sourceId" | "targetId">[]>();
  const excludeIds = new Set<string>([source._id.toString()]);
  for (const l of existing) {
    excludeIds.add(l.sourceId.toString());
    excludeIds.add(l.targetId.toString());
  }

  const rx = q ? new RegExp(escapeRegex(q), "i") : null;
  const filter: Record<string, unknown> = {
    projectId: project._id,
    deletedAt: null,
    _id: { $nin: [...excludeIds].map((id) => new Types.ObjectId(id)) },
  };
  if (rx) filter.$or = [{ key: rx }, { summary: rx }];

  const issues = await Issue.find(filter)
    .sort({ updatedAt: -1 })
    .limit(limit)
    .lean<IIssue[]>();

  return issues.map((i) => {
    const type = project.issueTypes.find(
      (t) => t._id.toString() === i.typeId.toString(),
    );
    return { key: i.key, summary: i.summary, typeIcon: type?.icon ?? "•" };
  });
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * สร้างลิงก์ระหว่าง 2 งานในโปรเจกต์เดียวกัน (สิทธิ์ issue:write).
 * relationship = มุมมองจากงานปัจจุบัน → แปลงเป็น source/target ตาม fromSource.
 */
export async function createLink(
  projectKey: string,
  currentKey: string,
  relationship: string,
  otherKey: string,
  userId: string,
): Promise<IssueLinkView> {
  const rel = LINK_RELATIONSHIPS.find((r) => r.value === relationship);
  if (!rel)
    throw errors.validation("ชนิดความสัมพันธ์ไม่ถูกต้อง", "relationship");

  const { project, role } = await getProjectForUser(projectKey, userId);
  requirePermission(role, "issue:write");

  await connectDB();
  const [current, other] = await Promise.all([
    Issue.findOne({
      key: currentKey.toUpperCase(),
      projectId: project._id,
      deletedAt: null,
    }).lean<IIssue>(),
    Issue.findOne({
      key: otherKey.toUpperCase(),
      projectId: project._id,
      deletedAt: null,
    }).lean<IIssue>(),
  ]);
  if (!current) throw errors.notFound("ไม่พบงานต้นทาง");
  if (!other) throw errors.notFound("ไม่พบงานที่จะลิงก์");
  if (current._id.equals(other._id)) {
    throw errors.validation("ลิงก์งานกับตัวเองไม่ได้", "target");
  }

  // fromSource=true → current เป็นต้นทาง; false → current เป็นปลายทาง
  const sourceId = rel.fromSource ? current._id : other._id;
  const targetId = rel.fromSource ? other._id : current._id;

  try {
    const created = await IssueLink.create({
      projectId: project._id,
      sourceId,
      targetId,
      type: rel.type,
      createdBy: new Types.ObjectId(userId),
    });
    const outward = created.sourceId.equals(current._id);
    return {
      id: created._id.toString(),
      type: rel.type,
      direction: outward ? "outward" : "inward",
      label: outward
        ? LINK_TYPES[rel.type].outward
        : LINK_TYPES[rel.type].inward,
      ...issueBrief(other, project),
    };
  } catch (err) {
    // unique index → มีลิงก์ชนิดนี้อยู่แล้ว
    if ((err as { code?: number }).code === 11000) {
      throw errors.conflict("มีลิงก์ความสัมพันธ์นี้อยู่แล้ว");
    }
    throw err;
  }
}

/** ลบลิงก์ (สิทธิ์ issue:write) — ตรวจว่าลิงก์นี้ผูกกับงานปัจจุบันจริง */
export async function deleteLink(
  projectKey: string,
  currentKey: string,
  linkId: string,
  userId: string,
): Promise<{ id: string }> {
  if (!Types.ObjectId.isValid(linkId)) {
    throw errors.validation("รหัสลิงก์ไม่ถูกต้อง", "linkId");
  }
  const { role } = await getIssueForUser(currentKey, userId);
  requirePermission(role, "issue:write");

  await connectDB();
  const link = await IssueLink.findById(linkId).lean<IIssueLink>();
  if (!link) throw errors.notFound("ไม่พบลิงก์นี้");

  const current = await Issue.findOne({ key: currentKey.toUpperCase() })
    .select("_id projectId")
    .lean<{ _id: Types.ObjectId; projectId: Types.ObjectId }>();
  // guard: ลิงก์ต้องอยู่ในโปรเจกต์เดียวกันและผูกกับงานปัจจุบัน
  if (
    !current ||
    (!link.sourceId.equals(current._id) && !link.targetId.equals(current._id))
  ) {
    throw errors.forbidden("ลิงก์นี้ไม่ได้ผูกกับงานนี้");
  }

  await IssueLink.deleteOne({ _id: link._id });
  return { id: link._id.toString() };
}

/** re-export ให้ client ใช้ชนิดได้ (เลี่ยง import ตรงจาก constants ซ้ำ) */
export type { LinkRelationship };

/**
 * ลบ issue ตาม key + related docs ให้ครบ (แอปยังไม่มีฟีเจอร์ลบ issue).
 * รัน: node --env-file=.env.local --import tsx scripts/delete-issue.ts <KEY>
 * ปลอดภัย: ปฏิเสธถ้า issue มีงานย่อย (parentId ชี้มา) เพื่อกันลบทิ้ง orphan tree.
 */
import mongoose from "mongoose";

import { connectDB } from "@/server/db/connect";
import {
  Issue,
  IssueLink,
  StatusHistory,
  ActivityLog,
  Comment,
  Notification,
} from "@/server/models";

async function main() {
  const key = process.argv[2];
  if (!key)
    throw new Error("ต้องระบุ issue key เช่น scripts/delete-issue.ts PENG-10");

  await connectDB();

  const issue = await Issue.findOne({ key });
  if (!issue) {
    console.log(`ไม่พบ issue ${key} (อาจถูกลบไปแล้ว)`);
    return;
  }
  const id = issue._id;

  const childCount = await Issue.countDocuments({ parentId: id });
  if (childCount > 0) {
    throw new Error(
      `${key} มีงานย่อย ${childCount} รายการ — ย้าย/ลบงานย่อยก่อน (script นี้ไม่ลบทั้ง tree)`,
    );
  }

  const results = {
    issue: (await Issue.deleteOne({ _id: id })).deletedCount,
    statusHistory: (await StatusHistory.deleteMany({ issueId: id }))
      .deletedCount,
    activityLog: (await ActivityLog.deleteMany({ issueId: id })).deletedCount,
    comments: (await Comment.deleteMany({ issueId: id })).deletedCount,
    notifications: (await Notification.deleteMany({ issueId: id }))
      .deletedCount,
    issueLinks: (
      await IssueLink.deleteMany({ $or: [{ sourceId: id }, { targetId: id }] })
    ).deletedCount,
  };

  console.log(`✅ ลบ ${key} (${issue.summary}) แล้ว:`);
  console.table(results);
}

main()
  .catch((err) => {
    console.error("❌", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

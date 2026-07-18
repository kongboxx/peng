/**
 * ลบ issue ขยะที่เกิดจาก e2e test / preview (summary ขึ้นต้นด้วย "E2E ")
 * พร้อม related docs ให้ครบ เพื่อให้บอร์ด/แดชบอร์ด demo ดูสมจริง.
 * รัน: node --env-file=.env.local --import tsx scripts/clean-e2e.ts
 * ดูก่อนลบ (dry-run): node --env-file=.env.local --import tsx scripts/clean-e2e.ts --dry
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

const E2E_PREFIX = /^E2E /;

async function main() {
  const dryRun = process.argv.includes("--dry");
  await connectDB();

  const junk = await Issue.find({ summary: E2E_PREFIX })
    .select("_id key summary")
    .lean();

  if (junk.length === 0) {
    console.log("✓ ไม่พบ issue ขยะ (summary ขึ้นต้น 'E2E ')");
    return;
  }

  console.log(`พบ ${junk.length} รายการ:`);
  for (const i of junk) console.log(`  • ${i.key} — ${i.summary}`);

  if (dryRun) {
    console.log("\n(dry-run) ยังไม่ลบ — ตัด --dry ออกเพื่อลบจริง");
    return;
  }

  const ids = junk.map((i) => i._id);
  const results = {
    issue: (await Issue.deleteMany({ _id: { $in: ids } })).deletedCount,
    statusHistory: (await StatusHistory.deleteMany({ issueId: { $in: ids } }))
      .deletedCount,
    activityLog: (await ActivityLog.deleteMany({ issueId: { $in: ids } }))
      .deletedCount,
    comments: (await Comment.deleteMany({ issueId: { $in: ids } }))
      .deletedCount,
    notifications: (await Notification.deleteMany({ issueId: { $in: ids } }))
      .deletedCount,
    issueLinks: (
      await IssueLink.deleteMany({
        $or: [{ sourceId: { $in: ids } }, { targetId: { $in: ids } }],
      })
    ).deletedCount,
  };

  console.log(`\n✅ ลบ issue ขยะ ${results.issue} รายการ + related docs:`);
  console.table(results);
}

main()
  .catch((err) => {
    console.error("❌", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

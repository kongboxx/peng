/**
 * Workflow transition — กติกาแบบ pure (ไม่แตะ DB/mongoose) เพื่อ unit-test ได้.
 * ใช้โดย transition.service (BR-003 allowed transition, BR-006 resolution).
 */

export interface TransitionRule {
  /** null = transition เริ่มต้น (สร้างงาน) — ไม่นับเป็นการย้ายจากสถานะจริง */
  fromStatusId: string | null;
  toStatusId: string;
}

/** BR-003: มี transition ที่อนุญาตจากสถานะปัจจุบัน → ปลายทางหรือไม่ */
export function isTransitionAllowed(
  transitions: readonly TransitionRule[],
  fromStatusId: string,
  toStatusId: string,
): boolean {
  return transitions.some(
    (t) =>
      t.fromStatusId !== null &&
      t.fromStatusId === fromStatusId &&
      t.toStatusId === toStatusId,
  );
}

export interface ResolutionEffect {
  resolution: string | null;
  resolvedAt: Date | null;
}

/**
 * BR-006: เข้าหมวด DONE → เซ็ต resolution (ค่าเริ่มต้น "Done") + resolvedAt;
 * ออกจาก DONE → ล้างทั้งคู่.
 */
export function resolveTransitionEffect(
  toCategory: string,
  resolution?: string,
  now: Date = new Date(),
): ResolutionEffect {
  const enteringDone = toCategory === "DONE";
  return {
    resolution: enteringDone ? (resolution ?? "Done") : null,
    resolvedAt: enteringDone ? now : null,
  };
}

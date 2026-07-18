/** normalize ค่า WIP limit: เก็บเฉพาะจำนวนเต็มบวก, ไม่งั้นถือว่า "ไม่จำกัด" (null) */
export function normalizeWipLimit(limit: number | null): number | null {
  if (limit == null || !Number.isInteger(limit) || limit <= 0) return null;
  return limit;
}

import { test, expect } from "@playwright/test";
import { login, createIssueViaUi, dragCardTo, PROJECT_KEY } from "./helpers";

test("ลากการ์ดจาก To Do → In Progress แล้ว persist", async ({ page }) => {
  await login(page);

  // มีการ์ดแน่ ๆ: สร้าง issue ใหม่ (เริ่มที่ To Do)
  const summary = `E2E ลากบอร์ด ${Date.now()}`;
  const key = await createIssueViaUi(page, summary);

  await page.goto(`/projects/${PROJECT_KEY}/board`);

  const card = page.locator(`[data-testid="board-card"][data-key="${key}"]`);
  await expect(card).toBeVisible();
  // รอ @dnd-kit mount (draggable = มี cursor-grab)
  await expect(card).toHaveClass(/cursor-grab/);

  const inProgress = page.locator(
    '[data-testid="board-column"][data-name="In Progress"]',
  );
  await dragCardTo(page, card, inProgress);

  // การ์ดย้ายเข้า In Progress (optimistic)
  await expect(inProgress.locator(`[data-key="${key}"]`)).toBeVisible();

  // persist: reload แล้วยังอยู่ In Progress
  await page.reload();
  await expect(
    page
      .locator('[data-testid="board-column"][data-name="In Progress"]')
      .locator(`[data-key="${key}"]`),
  ).toBeVisible();
});

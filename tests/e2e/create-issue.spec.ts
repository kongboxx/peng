import { test, expect } from "@playwright/test";
import { login, createIssueViaUi, PROJECT_KEY } from "./helpers";

test("สร้าง issue ใหม่ → redirect ไปหน้ารายละเอียด + แสดงหัวข้อ", async ({
  page,
}) => {
  await login(page);
  const summary = `E2E สร้างงาน ${Date.now()}`;
  const key = await createIssueViaUi(page, summary);

  expect(key).toMatch(new RegExp(`^${PROJECT_KEY}-\\d+$`));
  await expect(page.getByRole("heading", { name: summary })).toBeVisible();

  // งานใหม่ต้องโผล่ในรายการของโปรเจกต์ด้วย
  await page.goto(`/projects/${PROJECT_KEY}`);
  await expect(page.getByText(key)).toBeVisible();
});

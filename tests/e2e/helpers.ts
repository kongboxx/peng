import { expect, type Page } from "@playwright/test";

export const DEMO = { email: "demo@peng.local", password: "password123" };
export const PROJECT_KEY = "PENG";

/** ล็อกอินด้วย demo user แล้วรอเข้า dashboard */
export async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.fill('input[name="email"]', DEMO.email);
  await page.fill('input[name="password"]', DEMO.password);
  await page.getByRole("button", { name: "เข้าสู่ระบบ", exact: true }).click();
  await page.waitForURL("**/dashboard");
}

/** สร้าง issue ผ่าน UI จริง → คืน key ที่ได้ (เช่น PENG-3) */
export async function createIssueViaUi(
  page: Page,
  summary: string,
): Promise<string> {
  await page.goto(`/projects/${PROJECT_KEY}/issues/new`);
  const typeSelect = page.locator('select[name="typeId"]');
  const firstType = await typeSelect
    .locator("option:not([disabled])")
    .first()
    .getAttribute("value");
  await typeSelect.selectOption(firstType!);
  await page.fill('input[name="summary"]', summary);
  await page.getByRole("button", { name: "สร้าง Issue" }).click();
  await page.waitForURL(new RegExp(`/issues/(${PROJECT_KEY}-\\d+)`));
  const match = page.url().match(new RegExp(`/issues/(${PROJECT_KEY}-\\d+)`));
  expect(match).not.toBeNull();
  return match![1];
}

/**
 * ลากการ์ดไปยังคอลัมน์ปลายทางด้วย raw pointer moves —
 * @dnd-kit PointerSensor (distance 6px) ไม่ทำงานกับ page.dragTo ปกติ
 * จึงต้องขยับเป็นสเต็ปให้เกิน threshold + settle เหนือ droppable.
 */
export async function dragCardTo(
  page: Page,
  card: {
    boundingBox(): Promise<{
      x: number;
      y: number;
      width: number;
      height: number;
    } | null>;
  },
  target: {
    boundingBox(): Promise<{
      x: number;
      y: number;
      width: number;
      height: number;
    } | null>;
  },
): Promise<void> {
  const cb = await card.boundingBox();
  const tb = await target.boundingBox();
  if (!cb || !tb) throw new Error("หา bounding box ของการ์ด/คอลัมน์ไม่เจอ");

  const cx = cb.x + cb.width / 2;
  const cy = cb.y + cb.height / 2;
  const tx = tb.x + tb.width / 2;
  const ty = tb.y + tb.height / 2;

  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 12, cy + 12, { steps: 5 }); // เกิน activation
  await page.mouse.move(tx, ty, { steps: 12 });
  await page.mouse.move(tx, ty + 4, { steps: 3 }); // settle เหนือ droppable
  await page.mouse.up();
}

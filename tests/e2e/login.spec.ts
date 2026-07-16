import { test, expect } from "@playwright/test";
import { login, DEMO } from "./helpers";

test("login สำเร็จ → เข้าสู่ dashboard", async ({ page }) => {
  await login(page);
  await expect(page).toHaveURL(/\/dashboard/);
  // header แสดงอีเมลผู้ใช้ = ยืนยันว่ามี session จริง
  await expect(page.getByText(DEMO.email)).toBeVisible();
});

test("login ด้วยรหัสผ่านผิด → แสดง error, ไม่เข้าระบบ", async ({ page }) => {
  await page.goto("/login");
  await page.fill('input[name="email"]', DEMO.email);
  await page.fill('input[name="password"]', "wrong-password");
  await page.getByRole("button", { name: "เข้าสู่ระบบ", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

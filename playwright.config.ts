import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright e2e (spec T6.4) — ครอบ flow หลัก: login, สร้าง issue, ลากบอร์ด.
 * ต้องมี Docker (Mongo+Redis) ขึ้นก่อน. global-setup จะ seed ข้อมูลให้.
 *
 * รัน: npm run test:e2e   (unit ยังใช้ vitest แยก — e2e เป็น *.spec.ts เท่านั้น)
 */
const PORT = 3000;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false, // ใช้ DB ร่วม — เลี่ยง race
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "list" : [["list"], ["html", { open: "never" }]],
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    locale: "th-TH",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev",
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});

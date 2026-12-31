import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3100);

// Draw with the real GPU on a Mac. Software rendering is many times slower.
const gpu = process.platform === "darwin" ? ["--use-angle=metal", "--enable-gpu"] : [];

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 4,
  timeout: 60_000,
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure", launchOptions: { args: gpu } },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    // Safari animates differently from Chrome. Only the tests that are about that run here too.
    { name: "safari", grep: /@safari/, use: { ...devices["Desktop Safari"], viewport: { width: 1440, height: 900 }, launchOptions: {} } },
    { name: "safari-mobile", grep: /@safari/, use: { ...devices["iPhone 14"], launchOptions: {} } },
  ],
  webServer: { command: `pnpm start --port ${port}`, port, reuseExistingServer: !process.env.CI },
});

import { loadEnvConfig } from "@next/env";
import { defineConfig, devices } from "@playwright/test";

// values already in the environment win, as they do for Next itself
if (!process.env.NEXT_PUBLIC_SUPABASE_URL) loadEnvConfig(process.cwd(), true);

const port = Number(process.env.E2E_PORT ?? 3107);

/* The tests use the real Supabase project, but only members they create
   themselves ("zztest-..."). See e2e/support/team.ts. */
export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/support/sweep.ts",
  // more would compete for the CPU with the dev server
  workers: 3,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop",
      testIgnore: /phone\.spec/,
      use: {
        viewport: { width: 1280, height: 800 },
        launchOptions: {
          args: [
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
            "--autoplay-policy=no-user-gesture-required",
          ],
        },
      },
    },
    {
      name: "phone",
      testMatch: /phone\.spec/,
      use: { ...devices["Pixel 7"] },
    },
    {
      name: "iphone",
      testMatch: /phone\.spec/,
      grep: /@smoke/,
      // on Windows this WebKit cannot repeat a POST on a connection the server
      // has just closed ("rewinding of the data stream failed")
      retries: 1,
      use: { ...devices["iPhone 15"] },
    },
  ],
  webServer: {
    command: `npx next dev -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});

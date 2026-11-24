import { defineConfig, devices } from "@playwright/test";

// Server rendering tests (I23, ADR-0014): the production build (`npm run build` first) with `next start`, against a
// stub of the catalog API (e2e/stub-api, recorded responses). No Docker, database or models; runs in CI.
//   npm run build && npm run e2e:ssr
const webPort = 3100;
const stubPort = 4180;

export default defineConfig({
  testDir: "./e2e/ssr",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${String(webPort)}`,
    locale: "en-US",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: `node e2e/stub-api/server.mjs ${String(stubPort)}`,
      url: `http://localhost:${String(stubPort)}/health`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `npx next start --port ${String(webPort)}`,
      url: `http://localhost:${String(webPort)}/robots.txt`,
      reuseExistingServer: !process.env.CI,
      env: {
        API_INTERNAL_URL: `http://localhost:${String(stubPort)}`,
        SEO_ALLOW_INDEXING: "false",
        // Canonical URLs come from configuration, never from the request (spec 11 §8).
        SEO_PUBLIC_BASE_URL: "https://filmsearch.test",
        WEB_REVALIDATE_SECRET: "e2e-revalidate-secret-0123456789",
      },
    },
  ],
});

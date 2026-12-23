import { defineConfig } from "@playwright/test";

/**
 * V1.4.0 – automatizované E2E testování VELORA (fáze 8C).
 *
 * Všechny artefaktové výstupy jdou do `artifacts/qa-v1.4.0/` (gitignore),
 * aby se screenshoty ani logy nedostaly do Gitu.
 */
const VYSTUPY = "../artifacts/qa-v1.4.0";

export default defineConfig({
  testDir: "./tests",
  outputDir: `${VYSTUPY}/playwright-output`,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 4,
  retries: 0,
  reporter: [
    ["list"],
    ["json", { outputFile: `${VYSTUPY}/playwright-results.json` }],
  ],
  use: {
    baseURL: process.env.QA_WEB_URL ?? "http://localhost:5183",
    screenshot: "off",
    trace: "off",
    video: "off",
    locale: "cs-CZ",
  },
  projects: [
    {
      name: "desktop-1440",
      testMatch: ["catalog.spec.ts", "account.spec.ts", "purchase.spec.ts", "negative-forms.spec.ts", "guest.spec.ts", "security.spec.ts"],
      use: { viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile-390",
      testMatch: ["mobile.spec.ts", "security.spec.ts"],
      use: { viewport: { width: 390, height: 844 }, hasTouch: true },
    },
  ],
});

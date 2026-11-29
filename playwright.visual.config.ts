import { defineConfig, devices } from "@playwright/test";
import { cookieConsentStorageState } from "./tests/support/cookie-consent";

/**
 * Tests de regression visuelle, separes de la suite fonctionnelle (execution
 * plus lente, tolerance aux diffs a ajuster independamment). Premiere
 * execution : `npm run test:visual -- --update-snapshots` pour etablir les
 * captures de reference, versionnees dans tests/visual/*-snapshots/.
 */
export default defineConfig({
  testDir: "./tests/visual",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["html", { open: "never", outputFolder: "playwright-report-visual" }], ["list"]],
  timeout: 30_000,
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.02 },
  },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    // Choix du bandeau cookies deja enregistre : le bandeau ne masque ni boutons ni captures (tests/support/cookie-consent.ts).
    storageState: cookieConsentStorageState(process.env.E2E_BASE_URL ?? "http://localhost:3000"),
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});

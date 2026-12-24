import { defineConfig, devices } from "@playwright/test";

import { smokeEnv } from "./smoke-env";

/**
 * Visual smoke check (T-015) and axe (T-017) against the PRODUCTION build of both apps: run
 * `pnpm build` first, then `pnpm --filter @igs/e2e smoke`. Set PLAYWRIGHT_CHROMIUM_EXECUTABLE to use
 * a preinstalled Chromium.
 */
const executablePath = process.env["PLAYWRIGHT_CHROMIUM_EXECUTABLE"];
const env = smokeEnv;

/** Specs that change shop-wide settings: they run alone, once every other spec is done. */
const AFTER_THE_REST = "invoices.spec.ts";

const use = {
  ...devices["Desktop Chrome"],
  // CI uploads the traces of failed tests (e2e (smoke) job)
  trace: "retain-on-failure" as const,
  ...(executablePath ? { launchOptions: { executablePath } } : {}),
};

export default defineConfig({
  testDir: "./tests",
  testMatch: [
    "visual-smoke.spec.ts",
    "a11y.spec.ts",
    "account.spec.ts",
    "two-step.spec.ts",
    "staff.spec.ts",
    "audit.spec.ts",
    "delivery-settings.spec.ts",
    "coming-soon.spec.ts",
    "catalog.spec.ts",
    "stock.spec.ts",
    "recalls.spec.ts",
    "categories.spec.ts",
    "privacy.spec.ts",
    "prices.spec.ts",
    "storefront-browse.spec.ts",
    "storefront-search.spec.ts",
    "backoffice-dashboard.spec.ts",
    "session-limits.spec.ts",
    "reservations.spec.ts",
    "customer-accounts.spec.ts",
    "customer-terms.spec.ts",
    "orders.spec.ts",
    "promo-video.spec.ts",
    "product-import.spec.ts",
    "invoices.spec.ts",
  ],
  timeout: 30_000,
  reporter: process.env["CI"] ? "github" : "list",
  projects: [
    { name: "chromium", testIgnore: AFTER_THE_REST, use },
    // needs the pharmacy's real details, while other specs check the shop with its stand-ins
    { name: "after the rest", testMatch: AFTER_THE_REST, dependencies: ["chromium"], use },
  ],
  webServer: [
    {
      command: "pnpm --filter=@igs/web run start",
      url: "http://localhost:3000/nl",
      // the open storefront; production defaults to the coming-soon gate (#46), and refuses to open
      // while owner-only launch items are missing (#238): this test shop reports them instead
      env: { ...env, SITE_GATE: "off", LAUNCH_CHECK: "report", PROMO_CACHE_SECONDS: "1" },
      reuseExistingServer: false,
    },
    {
      // the same build with SITE_GATE unset: closed by default (coming-soon.spec.ts)
      command: "pnpm --filter=@igs/web exec next start --port 3002",
      url: "http://localhost:3002/api/health/live",
      // "" counts as unset, and overrides a SITE_GATE inherited from the shell
      env: { ...env, SITE_GATE: "" },
      reuseExistingServer: false,
    },
    {
      // the same build with customer accounts on (customer-terms.spec.ts); flags are read at runtime
      command: "pnpm --filter=@igs/web exec next start --port 3003",
      url: "http://localhost:3003/api/health/live",
      env: {
        ...env,
        SITE_GATE: "off",
        LAUNCH_CHECK: "report",
        STOREFRONT_URL: "http://localhost:3003",
        NEXT_PUBLIC_FEATURE_CUSTOMER_ACCOUNTS: "true",
        // invoices on request (invoices.spec.ts)
        NEXT_PUBLIC_FEATURE_CART: "true",
        NEXT_PUBLIC_FEATURE_INVOICES: "true",
        // and for companies, over the fake Peppol provider (the spec starts the worker itself)
        NEXT_PUBLIC_FEATURE_COMPANY_INVOICES: "true",
        PEPPOL_ACCESS_POINT: "fake",
      },
      reuseExistingServer: false,
    },
    {
      command: "pnpm --filter=@igs/platform run start",
      // the route the staging container health check calls (igs-pharma#48)
      url: "http://localhost:3001/api/health/live",
      // the /dev/ui gallery is a 404 in production unless switched on; Better Auth (and so the
      // passkeys' relying party) lives on the platform origin (36b)
      env: {
        ...env,
        AUTH_URL: "http://localhost:3001",
        UI_GALLERY: "on",
        NEXT_PUBLIC_FEATURE_INVOICES: "true",
        NEXT_PUBLIC_FEATURE_COMPANY_INVOICES: "true",
        PEPPOL_ACCESS_POINT: "fake",
      },
      reuseExistingServer: false,
    },
  ],
});

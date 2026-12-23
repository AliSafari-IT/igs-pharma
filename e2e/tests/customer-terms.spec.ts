import { randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";
import postgres from "postgres";

import { smokeDatabaseUrl } from "../smoke-env";

/**
 * igs-pharma#305: a customer accepts the terms before an account can be used, and the shop keeps the
 * proof. Runs against the storefront with customer accounts switched on (port 3003, the same
 * production build). Needs SMOKE_DATABASE_URL (a migrated database); skipped without it.
 *
 * The customers stay behind: their acceptances are append-only and hold on to the account.
 */
test.skip(!smokeDatabaseUrl, "set SMOKE_DATABASE_URL to a migrated database to run");
test.describe.configure({ mode: "serial" });

const WEB = "http://localhost:3003";
const PASSWORD = `smoke ${randomUUID()}`;
const newCustomer = `new-${randomUUID()}@example.test`;
const oldCustomer = `old-${randomUUID()}@example.test`;

let sql: postgres.Sql;

const acceptances = (email: string) => sql<{ terms_version: number | null; locale: string }[]>`
  SELECT a.terms_version, a.locale
  FROM identity.terms_acceptances a JOIN identity.users u ON u.id = a.user_id
  WHERE u.email = ${email}`;

/** The version the shop shows now; `null` while nobody published one. */
async function publishedTerms(): Promise<number | null> {
  const [row] = await sql<{ version: number }[]>`
    SELECT version FROM pharmacy.legal_document_versions
    WHERE document = 'terms' AND status = 'published'`;
  return row?.version ?? null;
}

/** Opens the account signed out, which asks to sign in first and then goes on to the account. */
async function openAccount(page: Page, locale: string, email: string) {
  await page.goto(`${WEB}/${locale}/account`, { waitUntil: "networkidle" });
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator('input[name="password"]').press("Enter");
}

async function expectAxeClean(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations.map((violation) => violation.id)).toEqual([]);
}

test.beforeAll(async () => {
  sql = postgres(smokeDatabaseUrl as string, { max: 1, ssl: "require", onnotice: () => {} });
  // five sign-ups an hour per address: start this run's count again, so the spec can be repeated
  await sql`DELETE FROM identity.rate_limits WHERE key LIKE ${"%|/sign-up/email"}`;
});

test.afterAll(async () => {
  await sql?.end({ timeout: 5 });
});

test("sign-up: refused without the tick, saved with it", async ({ page }) => {
  await page.goto(`${WEB}/nl/account/sign-up`, { waitUntil: "networkidle" });
  const terms = page.getByTestId("accept-terms");
  await expect(terms).not.toBeChecked();
  await page.locator('input[name="name"]').fill("Smoke Klant");
  await page.locator('input[name="email"]').fill(newCustomer);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator('input[name="password"]').press("Enter");

  await expect(terms).toHaveAttribute("aria-invalid", "true");
  await expect(
    page.getByText("Ga akkoord met de algemene voorwaarden om verder te gaan."),
  ).toHaveCount(2); // the summary and the field
  await expectAxeClean(page);
  expect(await sql`SELECT 1 FROM identity.users WHERE email = ${newCustomer}`).toHaveLength(0);

  await terms.focus();
  await page.keyboard.press("Space");
  await expect(terms).toBeChecked();
  await page.locator('input[name="password"]').press("Enter");
  await expect(page.getByTestId("sign-up-sent")).toBeVisible();

  expect(await acceptances(newCustomer)).toEqual([
    { terms_version: await publishedTerms(), locale: "nl" },
  ]);
});

test("a sign-up request that skips the form is refused", async ({ request }) => {
  const email = `skip-${randomUUID()}@example.test`;
  const response = await request.post(`${WEB}/api/auth/sign-up/email`, {
    headers: { origin: WEB },
    data: { email, password: PASSWORD, name: "Smoke", termsLocale: "nl" },
  });
  expect(response.status()).toBe(400);
  expect(await response.json()).toMatchObject({ code: "TERMS_NOT_ACCEPTED" });
  expect(await sql`SELECT 1 FROM identity.users WHERE email = ${email}`).toHaveLength(0);
});

test("who accepted at sign-up goes straight to the account", async ({ page }) => {
  await sql`UPDATE identity.users SET email_verified = true WHERE email = ${newCustomer}`;
  await openAccount(page, "nl", newCustomer);
  await page.waitForURL(`${WEB}/nl/account`);
});

test("an older customer accepts once, on the terms page", async ({ page }) => {
  // an account made before #305: the same password hash, no acceptance
  await sql.begin(async (tx) => {
    const [user] = await tx<{ id: string }[]>`
      INSERT INTO identity.users (id, name, email, email_verified, kind)
      VALUES (gen_random_uuid(), 'Smoke Client', ${oldCustomer}, true, 'customer') RETURNING id`;
    const id = (user as { id: string }).id;
    await tx`
      INSERT INTO identity.user_roles (id, user_id, role_key)
      VALUES (gen_random_uuid(), ${id}, 'customer')`;
    await tx`
      INSERT INTO identity.accounts (id, user_id, account_id, provider_id, password)
      SELECT gen_random_uuid(), ${id}, ${id}, a.provider_id, a.password
      FROM identity.accounts a JOIN identity.users u ON u.id = a.user_id
      WHERE u.email = ${newCustomer}`;
  });
  await openAccount(page, "fr", oldCustomer);
  await page.waitForURL(`${WEB}/fr/account/terms**`);
  await expect(page.getByTestId("accept-terms")).not.toBeChecked();
  await expectAxeClean(page);

  await page.getByTestId("accept-terms-submit").press("Enter");
  await expect(page.getByTestId("accept-terms")).toHaveAttribute("aria-invalid", "true");
  expect(await acceptances(oldCustomer)).toHaveLength(0);

  await page.getByTestId("accept-terms").focus();
  await page.keyboard.press("Space");
  await page.getByTestId("accept-terms-submit").press("Enter");
  await page.waitForURL(`${WEB}/fr/account`);
  expect(await acceptances(oldCustomer)).toEqual([
    { terms_version: await publishedTerms(), locale: "fr" },
  ]);

  // asked once: the terms page now sends them on
  await page.goto(`${WEB}/fr/account/terms`);
  await page.waitForURL(`${WEB}/fr/account`);
});

import { createHmac, randomInt, randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, type Page, expect, test } from "@playwright/test";
import postgres from "postgres";

import { smokeDatabaseUrl, smokeEnv } from "../smoke-env";

/**
 * igs-pharma#276: the catalogue file import against the production build. A signed-in owner
 * uploads a CSV, sees the preview (nothing written yet, the stock column ignored), applies it, and
 * finds the new draft with its price. Needs SMOKE_DATABASE_URL; skipped without it.
 */
test.skip(!smokeDatabaseUrl, "set SMOKE_DATABASE_URL to a migrated database to run");

const PLATFORM = "http://localhost:3001";

let sql: postgres.Sql;
let userId: string;
let token: string;
const cnk = `96${String(randomInt(0, 100_000)).padStart(5, "0")}`;
const nameNl = `Import E2E ${randomUUID().slice(0, 8)}`;

const signed = (value: string) =>
  encodeURIComponent(
    `${value}.${createHmac("sha256", smokeEnv.AUTH_SECRET).update(value).digest("base64")}`,
  );

async function signIn(context: BrowserContext) {
  await context.addCookies([
    { name: "better-auth.session_token", value: signed(token), url: PLATFORM },
  ]);
}

async function expectAxeClean(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  const blocking = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(blocking.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

test.beforeAll(async () => {
  sql = postgres(smokeDatabaseUrl as string, { max: 1, ssl: "require", onnotice: () => {} });
  const [user] = await sql<{ id: string }[]>`
    INSERT INTO identity.users (id, name, email, email_verified, kind)
    VALUES (gen_random_uuid(), 'Import Owner', ${`${randomUUID()}@example.test`}, true, 'staff')
    RETURNING id`;
  userId = (user as { id: string }).id;
  await sql`
    INSERT INTO identity.user_roles (id, user_id, role_key, location_id)
    VALUES (gen_random_uuid(), ${userId}, 'owner', NULL)`;
  await sql`
    INSERT INTO identity.passkeys (id, user_id, public_key, credential_id, counter, device_type, backed_up)
    VALUES (gen_random_uuid(), ${userId}, 'pk', ${randomUUID()}, 0, 'singleDevice', false)`;
  token = randomUUID();
  await sql`
    INSERT INTO identity.sessions (id, user_id, token, expires_at, mfa_verified_at)
    VALUES (gen_random_uuid(), ${userId}, ${token}, now() + interval '1 hour', now())`;
});

test.afterAll(async () => {
  if (sql) {
    await sql`DELETE FROM pricing.prices WHERE product_id IN (SELECT id FROM catalog.products WHERE cnk = ${cnk})`;
    await sql`DELETE FROM catalog.products WHERE cnk = ${cnk}`;
  }
  if (userId) await sql`DELETE FROM identity.users WHERE id = ${userId}`;
  await sql?.end({ timeout: 5 });
});

test("owner: upload, preview, apply; the draft gets its name and price", async ({
  page,
  context,
}) => {
  await signIn(context);
  await page.goto(`${PLATFORM}/products`, { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Import from file" }).click();
  await expect(page.getByRole("heading", { name: "Import products", level: 1 })).toBeVisible();
  await expectAxeClean(page);

  const csv = `CNK;Naam;Nom;Prijs;Voorraad\n${cnk};${nameNl};Import FR;7,49;12\n`;
  await page
    .getByLabel("Product file (CSV)")
    .setInputFiles({ name: "export.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Preview the import" }).click();

  await expect(page.getByRole("heading", { name: "Product import", level: 1 })).toBeVisible();
  await expect(page.getByTestId("import-status")).toHaveText("Preview: nothing has changed yet");
  await expect(page.getByTestId("import-stock-ignored")).toContainText("Voorraad");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody tr").first()).toContainText("New draft");
  const [before] = await sql<{ n: number }[]>`
    SELECT count(*)::int AS n FROM catalog.products WHERE cnk = ${cnk}`;
  expect(before?.n).toBe(0);
  await expectAxeClean(page);

  await page.getByRole("button", { name: "Import 1 product" }).click();
  await expect(page.getByTestId("import-applied")).toContainText("1 new draft product");
  await expect(page.getByTestId("import-applied")).toContainText("1 price set");

  await page.goto(`${PLATFORM}/products?q=${cnk}`, { waitUntil: "networkidle" });
  const row = page.locator("tbody tr").first();
  await expect(row).toContainText(nameNl);
  await expect(row).toContainText("Draft");
  await expect(row).toContainText("7.49");
});

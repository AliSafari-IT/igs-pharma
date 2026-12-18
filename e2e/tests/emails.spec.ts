import { createHmac, randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, type Page, expect, test } from "@playwright/test";
import postgres from "postgres";

import { smokeDatabaseUrl, smokeEnv } from "../smoke-env";

/**
 * The back-office e-mail centre (igs-pharma#298) against the production build: the owner finds the
 * seeded welcome mail and its live preview, writes a service notice, checks who gets it and sends it
 * to one customer; the send page shows it. A pharmacy assistant has no E-mails page. The delivery
 * itself (consent, retries, the welcome trigger) runs in the module's real-Postgres tests. Needs
 * SMOKE_DATABASE_URL (a migrated database).
 */
test.skip(!smokeDatabaseUrl, "set SMOKE_DATABASE_URL to a migrated database to run");

const PLATFORM = "http://localhost:3001";

let sql: postgres.Sql;
let ownerToken: string;
let assistantToken: string;
let customerEmail: string;
const tag = randomUUID().slice(0, 8);
const userIds: string[] = [];

const signed = (value: string) =>
  encodeURIComponent(
    `${value}.${createHmac("sha256", smokeEnv.AUTH_SECRET).update(value).digest("base64")}`,
  );

async function signIn(context: BrowserContext, token: string) {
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

async function user(kind: "staff" | "customer", role: string) {
  const email = `${kind}-${tag}-${randomUUID().slice(0, 6)}@example.test`;
  const [row] = await sql<{ id: string }[]>`
    INSERT INTO identity.users (id, name, email, email_verified, kind, locale)
    VALUES (gen_random_uuid(), ${`Person ${tag}`}, ${email}, true, ${kind}, 'nl')
    RETURNING id`;
  const id = (row as { id: string }).id;
  userIds.push(id);
  await sql`
    INSERT INTO identity.user_roles (id, user_id, role_key, location_id)
    VALUES (gen_random_uuid(), ${id}, ${role}, NULL)`;
  return { id, email };
}

async function staffSession(role: string) {
  const { id } = await user("staff", role);
  await sql`
    INSERT INTO identity.passkeys (id, user_id, public_key, credential_id, counter, device_type, backed_up)
    VALUES (gen_random_uuid(), ${id}, 'pk', ${randomUUID()}, 0, 'singleDevice', false)`;
  const token = randomUUID();
  await sql`
    INSERT INTO identity.sessions (id, user_id, token, expires_at, mfa_verified_at, passkey_checked_at)
    VALUES (gen_random_uuid(), ${id}, ${token}, now() + interval '1 hour', now(), now())`;
  return token;
}

test.beforeAll(async () => {
  sql = postgres(smokeDatabaseUrl as string, { max: 1, ssl: "require", onnotice: () => {} });
  ownerToken = await staffSession("owner");
  assistantToken = await staffSession("pharmacy_assistant");
  customerEmail = (await user("customer", "customer")).email;
});

test.afterAll(async () => {
  // the send and its template made here: nothing else points at them
  await sql`
    DELETE FROM messaging.deliveries WHERE campaign_id IN (
      SELECT c.id FROM messaging.campaigns c JOIN messaging.templates t ON t.id = c.template_id
      WHERE t.name = ${`Opening hours ${tag}`})`.catch(() => {});
  await sql`
    DELETE FROM messaging.campaigns WHERE template_id IN (
      SELECT id FROM messaging.templates WHERE name = ${`Opening hours ${tag}`})`.catch(() => {});
  await sql`DELETE FROM messaging.templates WHERE name = ${`Opening hours ${tag}`}`.catch(() => {});
  for (const id of userIds) {
    await sql`DELETE FROM identity.users WHERE id = ${id}`.catch(() => {});
  }
  await sql?.end({ timeout: 5 });
});

test.describe.configure({ mode: "serial" });

test("signed out: the E-mails page sends you to sign in", async ({ page }) => {
  await page.goto(`${PLATFORM}/emails`);
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("a pharmacy assistant has no E-mails page", async ({ page, context }) => {
  await signIn(context, assistantToken);
  await page.goto(`${PLATFORM}/emails`, { waitUntil: "networkidle" });
  await expect(page.getByRole("alert")).toContainText("can't see the e-mails");
  await expect(page.getByRole("link", { name: "E-mails", exact: true })).toHaveCount(0);
});

test("the owner sees the welcome mail with its live preview", async ({ page, context }) => {
  await signIn(context, ownerToken);
  await page.goto(`${PLATFORM}/emails`, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "E-mails", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Automatic", level: 2 })).toBeVisible();
  await expectAxeClean(page);
  await page.getByRole("link", { name: "Welcome mail" }).first().click();
  await expect(page.getByRole("heading", { name: "Welcome mail", level: 1 })).toBeVisible();
  const preview = page.frameLocator('[data-testid="email-preview"]');
  await expect(preview.getByRole("heading", { name: "Welkom bij IGS-Pharma" })).toBeVisible();
  await page.getByTestId("email-tab-fr").click();
  await expect(preview.getByRole("heading", { name: "Bienvenue chez IGS-Pharma" })).toBeVisible();
});

test("the owner edits an automatic order mail; it can't be switched off", async ({
  page,
  context,
}) => {
  await signIn(context, ownerToken);
  await page.goto(`${PLATFORM}/emails`, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Orders", level: 3 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Password changed" })).toBeVisible();
  await page.getByRole("link", { name: "Order shipped" }).first().click();
  await expect(page.getByRole("heading", { name: "Order shipped", level: 1 })).toBeVisible();
  await expect(page.getByTestId("email-always-on")).toBeVisible();
  await expect(page.getByTestId("email-enabled")).toHaveCount(0);
  await expect(page.getByTestId("email-values")).toContainText("{{tracking_link}}");
  // the preview shows made-up values and the logo
  const preview = page.frameLocator('[data-testid="email-preview"]');
  await expect(preview.getByText("IGS-2026-000123").first()).toBeVisible();
  await expect(preview.locator('img[src^="data:image/png"]')).toHaveCount(1);
});

test("the owner writes a service notice and sends it to one customer", async ({
  page,
  context,
}) => {
  await signIn(context, ownerToken);
  await page.goto(`${PLATFORM}/emails/templates/new?category=service`, {
    waitUntil: "networkidle",
  });
  await page.getByTestId("email-name").fill(`Opening hours ${tag}`);
  await page.getByTestId("email-subject").fill("Nieuwe openingsuren");
  await page.getByTestId("email-body").fill("Dag {{name}},\n\nVanaf maandag zijn we langer open.");
  // the preview follows the typing
  const preview = page.frameLocator('[data-testid="email-preview"]');
  await expect(preview.getByText("Vanaf maandag zijn we langer open.")).toBeVisible();
  await page.getByTestId("email-save").click();
  await expect(page).toHaveURL(/\/emails\/templates\/[0-9a-f-]+\?saved=1$/);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await page.getByTestId("email-send-link").click();
  await page.getByTestId("email-addresses").fill(`${customerEmail}\nnobody-${tag}@example.test`);
  await page.getByTestId("email-check").click();
  await expect(page.getByText("1 customer gets this e-mail")).toBeVisible();
  await expect(page.getByText("1 address belongs to no active customer")).toBeVisible();
  await page.getByTestId("email-send").click();
  await expect(page).toHaveURL(/\/emails\/campaigns\/[0-9a-f-]+\?created=1$/);
  await expect(page.getByText("On its way")).toBeVisible();
  await expectAxeClean(page);
});

import { createHmac, randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, type Page, expect, test } from "@playwright/test";
import postgres from "postgres";

import { smokeDatabaseUrl, smokeEnv } from "../smoke-env";

/**
 * Field intake in the back-office against the production build: a pharmacy assistant (no early-access
 * permission, so no "before launch" option) invites an address in French, sees it listed as Invited,
 * opens it and cancels it; an address that already has an account is listed as "Already a customer"
 * with no mail. The form checks itself before anything is sent. The sign-up half (the customer
 * confirms the address, the intake turns "Signed up") runs in the module's real-Postgres tests.
 * Needs SMOKE_DATABASE_URL (a migrated database).
 */
test.skip(!smokeDatabaseUrl, "set SMOKE_DATABASE_URL to a migrated database to run");

const PLATFORM = "http://localhost:3001";

let sql: postgres.Sql;
let staffId: string;
let token: string;
const tag = randomUUID().slice(0, 8);
const invited = `intake-${tag}@example.test`;
const existing = `intake-existing-${tag}@example.test`;
const userIds: string[] = [];

/** Better Auth's signed session cookie: `<token>.<base64 HMAC-SHA256>`, URI-encoded (better-call). */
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

async function user(email: string, kind: "staff" | "customer") {
  const [row] = await sql<{ id: string }[]>`
    INSERT INTO identity.users (id, name, email, email_verified, kind)
    VALUES (gen_random_uuid(), ${`Intake ${tag}`}, ${email}, true, ${kind})
    RETURNING id`;
  const id = (row as { id: string }).id;
  userIds.push(id);
  return id;
}

const intakeIds = () => sql<{ id: string }[]>`
  SELECT id FROM identity.field_intakes WHERE invited_by = ${staffId}`;

test.beforeAll(async () => {
  sql = postgres(smokeDatabaseUrl as string, { max: 1, ssl: "require", onnotice: () => {} });
  staffId = await user(`intake-staff-${tag}@example.test`, "staff");
  await sql`
    INSERT INTO identity.user_roles (id, user_id, role_key, location_id)
    VALUES (gen_random_uuid(), ${staffId}, 'pharmacy_assistant', NULL)`;
  await sql`
    INSERT INTO identity.passkeys (id, user_id, public_key, credential_id, counter, device_type, backed_up)
    VALUES (gen_random_uuid(), ${staffId}, 'pk', ${randomUUID()}, 0, 'singleDevice', false)`;
  token = randomUUID();
  await sql`
    INSERT INTO identity.sessions (id, user_id, token, expires_at, mfa_verified_at, passkey_checked_at)
    VALUES (gen_random_uuid(), ${staffId}, ${token}, now() + interval '1 hour', now(), now())`;
  await user(existing, "customer");
});

test.afterAll(async () => {
  for (const { id } of await intakeIds().catch(() => [])) {
    await sql`DELETE FROM audit.events WHERE entity_id = ${id}`.catch(() => {});
  }
  await sql`DELETE FROM identity.field_intakes WHERE invited_by = ${staffId}`.catch(() => {});
  await sql`DELETE FROM identity.mail_tokens WHERE to_email = ${invited}`.catch(() => {});
  for (const id of userIds) {
    await sql`DELETE FROM identity.users WHERE id = ${id}`.catch(() => {});
  }
  await sql?.end({ timeout: 5 });
});

test.describe.configure({ mode: "serial" });

test("signed out: the Field intake page sends you to sign in", async ({ page }) => {
  await page.goto(`${PLATFORM}/field-intake`);
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("an assistant sees the page in the nav, without the before-launch option; axe clean", async ({
  page,
  context,
}) => {
  await signIn(context);
  await page.goto(`${PLATFORM}/field-intake`, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Field intake", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Field intake" })).toBeVisible();
  await expect(page.getByText("see the shop before launch")).toHaveCount(0);
  await expectAxeClean(page);
});

test("the form checks itself first: nothing is sent", async ({ page, context }) => {
  await signIn(context);
  await page.goto(`${PLATFORM}/field-intake`, { waitUntil: "networkidle" });
  const form = page.getByTestId("field-intake-form");
  await form.getByLabel("E-mail address").fill("not-an-address");
  await form.getByTestId("field-intake-submit").click();
  await expect(form.getByText("doesn't look like an e-mail address")).toBeVisible();
  expect(await intakeIds()).toHaveLength(0);
});

test("invite in French: listed as Invited, the mail queued, audited; then cancelled", async ({
  page,
  context,
}) => {
  await signIn(context);
  await page.goto(`${PLATFORM}/field-intake`, { waitUntil: "networkidle" });
  const form = page.getByTestId("field-intake-form");
  await form.getByLabel("E-mail address").fill(invited);
  await form.getByLabel("Language of the mail").selectOption("fr");
  await form.getByLabel("Note for colleagues (optional)").fill("Asked at the counter");
  await form.getByTestId("field-intake-submit").click();
  await expect(page.getByTestId("field-intake-done")).toContainText("Invitation sent");

  const mails = await sql<{ template: string; locale: string }[]>`
    SELECT template, locale FROM identity.mail_tokens WHERE to_email = ${invited}`;
  expect(mails).toEqual([{ template: "customer_invited", locale: "fr" }]);
  const [intake] = await intakeIds();
  const actions = await sql<{ action: string }[]>`
    SELECT action FROM audit.events WHERE entity_id = ${(intake as { id: string }).id} ORDER BY seq`;
  expect(actions.map((a) => a.action)).toEqual(["identity.field_intake.registered"]);

  const row = page
    .getByTestId("field-intake-list")
    .getByRole("listitem")
    .filter({ hasText: invited });
  await expect(row.getByText("Invited", { exact: true })).toBeVisible();
  await row.getByText(invited).click();
  await expect(row.getByText("French")).toBeVisible();
  await expect(row.getByText("Asked at the counter")).toBeVisible();
  await row.getByRole("button", { name: "Cancel invitation" }).click();
  await row.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(
    page.getByTestId("field-intake-list").getByText("Cancelled", { exact: true }),
  ).toBeVisible();
  const [cancelled] = await sql<{ status: string; email: string | null }[]>`
    SELECT status, email FROM identity.field_intakes WHERE id = ${(intake as { id: string }).id}`;
  expect(cancelled).toEqual({ status: "cancelled", email: null });
});

test("an address that already has an account: no mail, listed as Already a customer", async ({
  page,
  context,
}) => {
  await signIn(context);
  await page.goto(`${PLATFORM}/field-intake`, { waitUntil: "networkidle" });
  const form = page.getByTestId("field-intake-form");
  await form.getByLabel("E-mail address").fill(existing);
  await form.getByTestId("field-intake-submit").click();
  await expect(page.getByTestId("field-intake-done")).toContainText("already has an account");
  await expect(
    page.getByTestId("field-intake-list").getByRole("listitem").filter({ hasText: existing }),
  ).toContainText("Already a customer");
  const mails = await sql`SELECT 1 FROM identity.mail_tokens WHERE to_email = ${existing}`;
  expect(mails).toHaveLength(0);
});

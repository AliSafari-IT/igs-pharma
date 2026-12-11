import { createHmac, randomInt, randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, type Page, expect, test } from "@playwright/test";
import postgres from "postgres";

import { smokeDatabaseUrl, smokeEnv } from "../smoke-env";

/**
 * The back-office Customers pages (igs-pharma#279) against the production build: the owner opens
 * Customers, searches by name and by order number, opens a customer and sees their order (a link to
 * the order page); the visit is in the audit trail. A pharmacy assistant has no Customers page. Staff
 * accounts are never listed. Suspend / reactivate and the sign-in mail run in the module's
 * real-Postgres tests (they need a fresh passkey check). Needs SMOKE_DATABASE_URL (a migrated database).
 */
test.skip(!smokeDatabaseUrl, "set SMOKE_DATABASE_URL to a migrated database to run");

const PLATFORM = "http://localhost:3001";

let sql: postgres.Sql;
let ownerToken: string;
let assistantToken: string;
let customerId: string;
let orderId: string;
const tag = randomUUID().slice(0, 8);
const customerName = `Customer ${tag}`;
const reference = `IGS-2026-${String(randomInt(900_000, 999_999))}`;
const userIds: string[] = [];

/** Better Auth's signed session cookie: `<token>.<base64 HMAC-SHA256>`, URI-encoded (better-call). */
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

async function user(name: string, kind: "staff" | "customer", role: string) {
  const [row] = await sql<{ id: string }[]>`
    INSERT INTO identity.users (id, name, email, email_verified, kind, locale)
    VALUES (gen_random_uuid(), ${name}, ${`${kind}-${randomUUID()}@example.test`}, true, ${kind}, 'fr')
    RETURNING id`;
  const id = (row as { id: string }).id;
  userIds.push(id);
  await sql`
    INSERT INTO identity.user_roles (id, user_id, role_key, location_id)
    VALUES (gen_random_uuid(), ${id}, ${role}, NULL)`;
  return id;
}

/** A staff member with a passkey and a verified session; returns the session token. */
async function staffSession(role: string) {
  const id = await user(`Staff ${tag}`, "staff", role);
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
  customerId = await user(customerName, "customer", "customer");
  orderId = randomUUID();
  const checkoutId = `0192f000-0000-7000-8000-${randomUUID().replaceAll("-", "").slice(0, 12)}`;
  // orders are append-only: this one stays, like the other order specs' (no personal data in it)
  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO orders.orders (id, checkout_id, reference, customer_id, locale, needs_review,
        total_cents, vat_cents, created_by_type, created_by_id, updated_by_type, updated_by_id)
      VALUES (${orderId}, ${checkoutId}, ${reference}, ${customerId}, 'fr', false, 990, 172,
        'user', ${customerId}, 'user', ${customerId})`;
    await tx`
      INSERT INTO orders.order_lines (id, order_id, product_id, cnk, name, is_medicine, vat_class,
        quantity, unit_price_cents, line_total_cents, vat_cents)
      VALUES (${randomUUID()}, ${orderId}, ${randomUUID()}, '9800001', 'Pleisters', false, 'BE_21',
        1, 990, 990, 172)`;
    await tx`
      INSERT INTO orders.order_contacts (order_id, name, email, phone)
      VALUES (${orderId}, 'Demo Klant', 'demo@example.test', '+32470123456')`;
  });
});

test.afterAll(async () => {
  await sql`DELETE FROM audit.events WHERE entity_id = ${customerId}`.catch(() => {});
  for (const id of userIds) {
    await sql`DELETE FROM identity.users WHERE id = ${id}`.catch(() => {});
  }
  await sql?.end({ timeout: 5 });
});

test.describe.configure({ mode: "serial" });

test("signed out: the Customers page sends you to sign in", async ({ page }) => {
  await page.goto(`${PLATFORM}/customers`);
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("a pharmacy assistant has no Customers page", async ({ page, context }) => {
  await signIn(context, assistantToken);
  await page.goto(`${PLATFORM}/customers`, { waitUntil: "networkidle" });
  await expect(page.getByRole("alert")).toContainText("not allowed");
  await expect(page.getByRole("link", { name: "Customers", exact: true })).toHaveCount(0);
  await expect(page.getByText(customerName)).toHaveCount(0);
});

test("the owner searches by name, never sees staff, opens the customer and their order", async ({
  page,
  context,
}) => {
  await signIn(context, ownerToken);
  await page.goto(`${PLATFORM}/customers`, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Customers", level: 1 })).toBeVisible();
  await page.getByLabel("Name, e-mail address or order number").fill(tag);
  await page.getByRole("button", { name: "Search" }).click();
  const rows = page.getByTestId("customer-row");
  // the staff accounts made above share the tag: only the customer is listed
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(customerName);
  await expect(rows.first()).toContainText("Active");
  await expectAxeClean(page);

  await rows.first().getByRole("link", { name: customerName }).click();
  await expect(page.getByRole("heading", { name: customerName, level: 1 })).toBeVisible();
  await expect(page.getByTestId("customer-status")).toHaveText("Active");
  await expect(page.getByText("French")).toBeVisible();
  const order = page.getByTestId("customer-order-row");
  await expect(order).toHaveCount(1);
  await expectAxeClean(page);
  await order.getByRole("link", { name: reference }).click();
  await expect(page).toHaveURL(new RegExp(`/orders/${orderId}$`));

  // the visit is audited: who looked at whom, ids only
  const audit = await sql<{ action: string; data: Record<string, unknown> }[]>`
    SELECT action, data FROM audit.events WHERE entity_id = ${customerId}`;
  expect(audit).toContainEqual({
    action: "identity.customer.viewed",
    data: { userId: customerId },
  });
});

test("the owner finds the customer by order number", async ({ page, context }) => {
  await signIn(context, ownerToken);
  await page.goto(`${PLATFORM}/customers?q=${reference.toLowerCase()}`, {
    waitUntil: "networkidle",
  });
  await expect(page.getByTestId("customer-row")).toHaveCount(1);
  await expect(page.getByTestId("customer-row")).toContainText(customerName);
});

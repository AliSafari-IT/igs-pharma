import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { createHash, createHmac, randomBytes, randomInt, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, type Page, expect, test } from "@playwright/test";
import postgres from "postgres";

import { smokeDatabaseUrl, smokeEnv } from "../smoke-env";

/**
 * igs-pharma#309: a guest asks for the invoice of a paid order through its status link and downloads
 * the PDF; staff find it in the back-office. Runs against the servers with invoices switched on (3003
 * and 3001), after the other specs: it needs the pharmacy's real details, which they check without.
 * igs-pharma#311: a company's invoice goes over Peppol, here with the fake provider and the real worker.
 *
 * The invoices stay behind: an issued document can't be deleted, and holds on to its order.
 */
test.skip(!smokeDatabaseUrl, "set SMOKE_DATABASE_URL to a migrated database to run");
test.describe.configure({ mode: "serial" });

const WEB = "http://localhost:3003";
const PLATFORM = "http://localhost:3001";

let sql: postgres.Sql;
let addedDetails = false;

interface Order {
  readonly id: string;
  readonly reference: string;
  readonly token: string;
}

/** A paid guest order as the checkout and Mollie leave it, openable by its status link. */
async function paidOrder(): Promise<Order> {
  const id = randomUUID();
  const reference = `IGS-2026-${randomInt(100_000, 899_999)}`;
  const token = randomBytes(16).toString("base64url");
  const cnk = `97${String(randomInt(0, 100_000)).padStart(5, "0")}`;
  const [product] = await sql<{ id: string }[]>`
    INSERT INTO catalog.products (id, cnk, product_type, legal_status, vat_class, status)
    VALUES (gen_random_uuid(), ${cnk}, 'medical_device', 'general_sale', 'BE_21', 'draft')
    RETURNING id`;
  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO orders.orders (id, checkout_id, reference, status_token_hash, locale, needs_review,
        total_cents, vat_cents, created_by_type, created_by_id, updated_by_type, updated_by_id)
      VALUES (${id}, ${randomUUID()}, ${reference}, ${createHash("sha256").update(token).digest("hex")},
        'nl', false, 1210, 210, 'anonymous', 'guest', 'anonymous', 'guest')`;
    await tx`
      INSERT INTO orders.order_lines (id, order_id, product_id, cnk, name, is_medicine, vat_class,
        quantity, unit_price_cents, line_total_cents, vat_cents)
      VALUES (${randomUUID()}, ${id}, ${(product as { id: string }).id}, ${cnk}, 'Thermometer', false,
        'BE_21', 1, 1210, 1210, 210)`;
    await tx`
      INSERT INTO orders.order_contacts (order_id, name, email, phone)
      VALUES (${id}, 'Contact Persoon', 'demo@example.test', '+32470123456')`;
    await tx`
      INSERT INTO orders.payments (id, order_id, provider, amount_cents, status)
      VALUES (${randomUUID()}, ${id}, 'mollie', 1210, 'paid')`;
  });
  await sql`
    UPDATE orders.orders SET status = 'ready_to_prepare', version = version + 1,
      updated_by_type = 'system', updated_by_id = 'payments', updated_at = now()
    WHERE id = ${id}`;
  return { id, reference, token };
}

/**
 * The real worker (its build) with the fake Peppol provider: sends what the shop wrote down. The queues
 * are the migrate entry's work, as on the server.
 */
function startWorker(): ChildProcess {
  const cwd = path.resolve(__dirname, "../../apps/worker");
  const env = {
    ...process.env,
    ...smokeEnv,
    NODE_ENV: "test",
    NEXT_PUBLIC_FEATURE_INVOICES: "true",
    NEXT_PUBLIC_FEATURE_COMPANY_INVOICES: "true",
    PEPPOL_ACCESS_POINT: "fake",
  };
  execFileSync("node", ["dist/migrate.js"], { cwd, env, stdio: "pipe", timeout: 90_000 });
  return spawn("node", ["dist/index.js"], { cwd, env, stdio: "ignore" });
}

/** A signed-in owner, with their second step done. */
async function signInOwner(context: BrowserContext) {
  const [user] = await sql<{ id: string }[]>`
    INSERT INTO identity.users (id, name, email, email_verified, kind)
    VALUES (gen_random_uuid(), 'Olive Owner', ${`${randomUUID()}@example.test`}, true, 'staff')
    RETURNING id`;
  const userId = (user as { id: string }).id;
  const token = randomUUID();
  await sql`
    INSERT INTO identity.user_roles (id, user_id, role_key, location_id)
    VALUES (gen_random_uuid(), ${userId}, 'owner', NULL)`;
  await sql`
    INSERT INTO identity.passkeys (id, user_id, public_key, credential_id, counter, device_type, backed_up)
    VALUES (gen_random_uuid(), ${userId}, 'pk', ${randomUUID()}, 0, 'singleDevice', false)`;
  await sql`
    INSERT INTO identity.sessions (id, user_id, token, expires_at, mfa_verified_at)
    VALUES (gen_random_uuid(), ${userId}, ${token}, now() + interval '1 hour', now())`;
  const signature = createHmac("sha256", smokeEnv.AUTH_SECRET).update(token).digest("base64");
  await context.addCookies([
    {
      name: "better-auth.session_token",
      value: encodeURIComponent(`${token}.${signature}`),
      url: PLATFORM,
    },
  ]);
}

async function expectAxeClean(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  const blocking = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(blocking.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

let asked: Order;
let byPhone: Order;
let company: Order;
let notOnPeppol: Order;
let worker: ChildProcess | undefined;
let invoiceNumber: string;

test.beforeAll(async () => {
  sql = postgres(smokeDatabaseUrl as string, { max: 1, ssl: "require", onnotice: () => {} });
  const added = await sql`
    INSERT INTO pharmacy.details (key, name, legal_name, street, postal_code, city, phone, email,
      pharmacist_titular, authorisation_number, vat_number, confirmed, updated_by_type, updated_by_id)
    VALUES ('pharmacy', 'Demo Apotheek', 'Demo Pharma BV', 'Kerkstraat 1', '2000', 'Antwerpen',
      '+32 3 000 00 00', 'info@example.test', 'A. Pharmacist', '123456', 'BE 0739.742.487', true,
      'system', 'e2e')
    ON CONFLICT (key) DO NOTHING RETURNING key`;
  addedDetails = added.length > 0;
  asked = await paidOrder();
  byPhone = await paidOrder();
  company = await paidOrder();
  notOnPeppol = await paidOrder();
});

test.afterAll(async () => {
  worker?.kill();
  if (addedDetails) await sql`DELETE FROM pharmacy.details WHERE updated_by_id = 'e2e'`;
  await sql?.end();
});

test("a guest asks for an invoice and downloads the PDF", async ({ page, request }) => {
  await page.goto(`${WEB}/nl/orders/${asked.id}?t=${asked.token}`);
  await page.getByText("Een factuur vragen").click();
  const form = page.getByTestId("invoice-form");
  // the status link shows nobody's name: the form of a guest opens empty
  await expect(form.getByLabel("Naam")).toHaveValue("");
  await expectAxeClean(page);

  await form.getByLabel("Straat en nummer").fill("Demostraat 12");
  await form.getByLabel("Postcode").fill("99");
  await form.getByLabel("Gemeente").fill("Brussel");
  await form.getByRole("button", { name: "Maak mijn factuur" }).click();
  await expect(form.getByTestId("error-summary")).toContainText("Vul je naam in.");
  await expect(form.getByTestId("error-summary")).toContainText("postcode");
  await expect(form.getByLabel("Straat en nummer")).toHaveValue("Demostraat 12");

  await form.getByLabel("Naam").fill("Zoë Peeters");
  await form.getByLabel("Postcode").fill("1000");
  await form.getByRole("button", { name: "Maak mijn factuur" }).click();
  const link = page.getByTestId("order-invoices").getByRole("link");
  await expect(link).toHaveText(/Download factuur INV-\d{4}-\d{6} \(pdf\)/);
  await expect(page.getByTestId("invoice-form")).toHaveCount(0);
  invoiceNumber = /INV-\d{4}-\d{6}/.exec((await link.textContent()) ?? "")?.[0] ?? "";
  await expectAxeClean(page);

  const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
  expect(download.suggestedFilename()).toBe(`${invoiceNumber}.pdf`);
  expect((await readFile(await download.path())).subarray(0, 5).toString()).toBe("%PDF-");

  // never cached, and nobody else's: without the link, or with another order's, it isn't there
  const url = `${WEB}${await link.getAttribute("href")}`;
  const mine = await request.get(url);
  expect(mine.status()).toBe(200);
  expect(mine.headers()["cache-control"]).toContain("no-store");
  for (const other of [url.split("?")[0] as string, url.replace(asked.token, byPhone.token)]) {
    expect((await request.get(other)).status()).toBe(404);
  }
});

test("the owner finds the invoice, and makes one for a customer who calls", async ({
  page,
  context,
}) => {
  await signInOwner(context);
  await page.goto(`${PLATFORM}/orders/${byPhone.id}`, { waitUntil: "networkidle" });
  const form = page.getByTestId("invoice-form");
  await expect(form.getByLabel("Name")).toHaveValue("Contact Persoon");
  await form.getByLabel("Street and number").fill("Kerkstraat 5");
  await form.getByLabel("Postal code").fill("0");
  await form.getByLabel("City").fill("Gent");
  await form.getByRole("button", { name: "Make the invoice" }).click();
  await expect(form.getByText("No invoice was made")).toBeVisible();
  await expect(form.getByLabel("City")).toHaveValue("Gent");
  await form.getByLabel("Postal code").fill("9000");
  await form.getByRole("button", { name: "Make the invoice" }).click();
  await expect(page.getByTestId("order-invoices")).toContainText(/INV-\d{4}-\d{6}/);
  await expect(page.getByTestId("invoice-form")).toHaveCount(0);

  await page
    .getByRole("navigation", { name: "Back-office" })
    .getByRole("link", { name: "Invoices" })
    .click();
  await expect(page).toHaveURL(`${PLATFORM}/invoices`);
  await page.getByLabel("Search by number, order or customer").fill(asked.reference);
  await page.getByRole("button", { name: "Search" }).click();
  const row = page.getByRole("row", { name: new RegExp(invoiceNumber) });
  await expect(row).toContainText("Zoë Peeters");
  await expect(row).toContainText("€12.10");
  await expectAxeClean(page);

  const href = await row.getByRole("link", { name: /PDF/ }).getAttribute("href");
  const pdf = await page.request.get(`${PLATFORM}${href}`);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
});

test("a company asks for an invoice, and staff see that Peppol delivered it", async ({
  page,
  context,
}) => {
  test.setTimeout(150_000);
  /** Asks for the invoice of `order` for the company with this number. */
  const ask = async (order: Order, number: string) => {
    await page.goto(`${WEB}/nl/orders/${order.id}?t=${order.token}`);
    await page.getByText("Een factuur vragen").click();
    const form = page.getByTestId("invoice-form");
    // the number is asked only of a company
    await expect(form.getByLabel("Ondernemingsnummer")).toBeHidden();
    await form.getByLabel("Voor een Belgisch bedrijf").check();
    await form.getByLabel("Ondernemingsnummer").fill("0123456748");
    await form.getByLabel("Naam of bedrijfsnaam").fill("Demo Klant NV");
    await form.getByLabel("Straat en nummer").fill("Demostraat 12");
    await form.getByLabel("Postcode").fill("1000");
    await form.getByLabel("Gemeente").fill("Brussel");
    await form.getByRole("button", { name: "Maak mijn factuur" }).click();
    await expect(form.getByTestId("error-summary")).toContainText("geldig Belgisch");
    await expect(form.getByLabel("Voor een Belgisch bedrijf")).toBeChecked();
    await expect(form.getByLabel("Naam of bedrijfsnaam")).toHaveValue("Demo Klant NV");
    await expectAxeClean(page);
    await form.getByLabel("Ondernemingsnummer").fill(number);
    await form.getByRole("button", { name: "Maak mijn factuur" }).click();
    await expect(page.getByTestId("invoice-peppol")).toHaveText("Nog niet verstuurd via Peppol");
  };
  await ask(company, "0123.456.749");
  // the fake provider's company that is not on Peppol
  await ask(notOnPeppol, "0000.000.097");

  worker = startWorker();
  const statuses = async () =>
    (
      await sql<{ status: string }[]>`
        SELECT t.status FROM invoicing.transmissions t
        JOIN invoicing.documents d ON d.id = t.document_id
        WHERE d.order_id IN (${company.id}, ${notOnPeppol.id})
        ORDER BY d.order_id = ${notOnPeppol.id}`
    ).map(({ status }) => status);
  await expect.poll(statuses, { timeout: 60_000 }).toEqual(["delivered", "not_reachable"]);

  await page.goto(`${WEB}/nl/orders/${company.id}?t=${company.token}`);
  await expect(page.getByTestId("invoice-peppol")).toHaveText("Verstuurd via Peppol");

  await signInOwner(context);
  await page.goto(`${PLATFORM}/invoices?q=${company.reference}`, { waitUntil: "networkidle" });
  const row = page.getByRole("row", { name: new RegExp(company.reference) });
  await expect(row.getByTestId("peppol-status")).toContainText("Delivered");
  await expect(row.getByRole("button", { name: "Send again" })).toHaveCount(0);
  const [xml] = await Promise.all([
    page.waitForEvent("download"),
    row.getByRole("link", { name: /XML/ }).click(),
  ]);
  expect(xml.suggestedFilename()).toMatch(/^INV-\d{4}-\d{6}\.xml$/);
  expect(await readFile(await xml.path(), "utf8")).toContain("Demo Klant NV");

  await page.getByRole("link", { name: "Needs attention" }).click();
  const stopped = page.getByRole("row", { name: new RegExp(notOnPeppol.reference) });
  await expect(stopped).toContainText("Not on Peppol");
  await expect(page.getByRole("row", { name: new RegExp(company.reference) })).toHaveCount(0);
  await expectAxeClean(page);
  await stopped.getByRole("button", { name: "Send again" }).click();
  // on its way again, so off this list until the worker finds the same answer
  await expect(stopped).toHaveCount(0);
  await expect.poll(statuses, { timeout: 30_000 }).toEqual(["delivered", "not_reachable"]);
});

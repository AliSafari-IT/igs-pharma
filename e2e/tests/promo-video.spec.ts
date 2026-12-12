import { randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import postgres from "postgres";

import { smokeDatabaseUrl } from "../smoke-env";

/**
 * igs-pharma#268: the "What's new" promo modal on the open storefront (:3000, SITE_GATE=off), against
 * the production build. The promo is switched on directly in the database (the back-office form is
 * covered by the module's tests); the storefront caches its read per language for two minutes, so the
 * "nothing saved yet" check uses a language the rest of the run does not touch. Needs
 * SMOKE_DATABASE_URL (a migrated database).
 */
test.skip(!smokeDatabaseUrl, "set SMOKE_DATABASE_URL to a migrated database to run");
test.describe.configure({ mode: "serial" });

const OPEN = "http://localhost:3000";
const CLOSED = "http://localhost:3002";

let sql: postgres.Sql;
let mediaId: string;
let promoId: string;
const bytes = Buffer.concat([
  Buffer.from([
    0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0, 0x69, 0x73, 0x6f, 0x6d,
    0x6d, 0x70, 0x34, 0x31,
  ]),
  Buffer.alloc(4000, 7),
]);

test.beforeAll(async () => {
  sql = postgres(smokeDatabaseUrl as string, {
    ssl: process.env["SMOKE_DATABASE_SSL"] === "off" ? false : "require",
    max: 1,
    onnotice: () => undefined,
  });
  await sql`DELETE FROM promo.texts`;
  await sql`DELETE FROM promo.promos`;
  await sql`DELETE FROM promo.media`;
});
test.afterAll(async () => {
  await sql`DELETE FROM promo.texts`;
  await sql`DELETE FROM promo.promos`;
  await sql`DELETE FROM promo.media`;
  await sql.end();
});

type Page = import("@playwright/test").Page;
const modal = (page: Page) => page.getByRole("dialog");

/**
 * Opens a page of the open shop until the promo shows. The storefront keeps its read of the promo for a
 * moment (one second in this run), and an earlier page load may have cached "no promo": the first load
 * after seeding can still be the old answer.
 */
async function openWithPromo(page: Page, url: string) {
  for (let attempt = 0; attempt < 8; attempt++) {
    await page.goto(url, { waitUntil: "networkidle" });
    if (
      await page
        .getByTestId("promo-modal")
        .evaluate((el: HTMLDialogElement) => el.open, undefined, { timeout: 1500 })
        .catch(() => false)
    ) {
      return;
    }
    await page.waitForTimeout(1200);
  }
}

test("nothing is shown while no promo is switched on", async ({ page }) => {
  await page.goto(`${OPEN}/fr`, { waitUntil: "networkidle" });
  await expect(page.getByTestId("shell")).toBeVisible();
  await expect(page.getByTestId("promo-modal")).toHaveCount(0);
});

test.describe("a live promo", () => {
  test.beforeAll(async () => {
    const [media] = await sql<{ id: string }[]>`
      INSERT INTO promo.media (id, content_type, byte_size, sha256, data, created_by_type, created_by_id)
      VALUES (${randomUUID()}, 'video/mp4', ${bytes.length}, 'e2e', ${bytes}, 'user', 'e2e') RETURNING id`;
    mediaId = media?.id ?? "";
    const [promo] = await sql<{ id: string }[]>`
      INSERT INTO promo.promos (id, audience, enabled, content_version, default_media_id, link_url, updated_by_type, updated_by_id)
      VALUES (${randomUUID()}, 'storefront', true, 1, ${mediaId}, '/search', 'user', 'e2e') RETURNING id`;
    promoId = promo?.id ?? "";
    for (const [locale, title, text, button] of [
      [
        "nl",
        "Welkom in onze vernieuwde webshop",
        "Bestel uw producten nu nog eenvoudiger online.",
        "Ontdek het aanbod",
      ],
      [
        "en",
        "Welcome to Our New Online Pharmacy",
        "Order your health essentials online with ease.",
        "Start browsing",
      ],
    ] as const) {
      await sql`INSERT INTO promo.texts (promo_id, locale, title, body, button_text) VALUES (${promoId}, ${locale}, ${title}, ${text}, ${button})`;
    }
  });

  test("shows once: Escape closes it, the same version stays closed after a reload", async ({
    page,
  }) => {
    await openWithPromo(page, `${OPEN}/nl`);
    const dialog = modal(page);
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleName("Welkom in onze vernieuwde webshop");
    await expect(dialog.getByTestId("promo-button")).toHaveAttribute("href", "/nl/search");
    // focus starts inside, and Tab never leaves the dialog
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => document.activeElement?.closest("dialog") !== null)).toBe(
        true,
      );
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem("igs-promo-seen"))).toBe("1");
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByTestId("promo-modal")).toBeHidden();
  });

  test("a new version shows it again, and the button counts as seen", async ({ page }) => {
    await openWithPromo(page, `${OPEN}/nl`);
    await page.evaluate(() => localStorage.setItem("igs-promo-seen", "0"));
    await page.reload({ waitUntil: "networkidle" });
    await expect(modal(page)).toBeVisible();
    await modal(page).getByTestId("promo-button").click();
    await expect(page).toHaveURL(`${OPEN}/nl/search`);
    expect(await page.evaluate(() => localStorage.getItem("igs-promo-seen"))).toBe("1");
    await expect(page.getByTestId("promo-modal")).toBeHidden();
  });

  test("a language without a translation falls back to Dutch", async ({ page }) => {
    await openWithPromo(page, `${OPEN}/de`);
    await expect(modal(page)).toHaveAccessibleName("Welkom in onze vernieuwde webshop");
    await modal(page).getByTestId("promo-close").click();
    await expect(modal(page)).toBeHidden();
  });

  test("works at 320 px and is accessible", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 320, height: 640 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await openWithPromo(page, `${OPEN}/en`);
    const dialog = modal(page);
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(
      box && box.x >= 0 && box.x + box.width <= 320 && box.y >= 0 && box.y + box.height <= 640,
    ).toBe(true);
    await expect(dialog.getByTestId("promo-close")).toBeInViewport();
    // reduced motion: the video does not start by itself
    expect(
      await page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).paused),
    ).toBe(true);
    const { violations } = await new AxeBuilder({ page }).include("dialog").analyze();
    expect(
      violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id),
    ).toEqual([]);
    await context.close();
  });

  test("never on the closed shop", async ({ page }) => {
    await page.goto(`${CLOSED}/nl`, { waitUntil: "networkidle" });
    await expect(page.getByTestId("promo-modal")).toHaveCount(0);
  });

  test("the video is served in ranges, and only while the promo is on", async ({ request }) => {
    const part = await request.get(`${OPEN}/api/promo/media/${mediaId}`, {
      headers: { range: "bytes=0-99" },
    });
    expect(part.status()).toBe(206);
    expect(part.headers()["content-range"]).toBe(`bytes 0-99/${bytes.length}`);
    expect(part.headers()["content-type"]).toBe("video/mp4");
    expect((await part.body()).length).toBe(100);
    expect(
      (
        await request.get(`${OPEN}/api/promo/media/${mediaId}`, {
          headers: { range: "bytes=999999-" },
        })
      ).status(),
    ).toBe(416);
    // the closed shop's pre-launch preview (on by default) shows the promo too, so it serves the
    // video of a live promo (igs-pharma#289); every other API route stays closed there
    const closed = await request.get(`${CLOSED}/api/promo/media/${mediaId}`, {
      headers: { range: "bytes=0-99" },
    });
    expect(closed.status()).toBe(206);
    await sql`UPDATE promo.promos SET enabled = false WHERE id = ${promoId}`;
    expect((await request.get(`${OPEN}/api/promo/media/${mediaId}`)).status()).toBe(404);
    expect((await request.get(`${CLOSED}/api/promo/media/${mediaId}`)).status()).toBe(404);
  });
});

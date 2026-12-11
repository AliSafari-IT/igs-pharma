import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * igs-pharma#46 (IGS-D4): the storefront's site gate against the PRODUCTION build. :3002 runs with
 * SITE_GATE unset, so it is in preview by default: the Opening-soon page once a week, then the shop
 * to look around in, cart and checkout included; no order is placed. :3000 runs with SITE_GATE=off (the open site).
 */
const GATED = "http://localhost:3002";
const OPEN = "http://localhost:3000";

test("preview by default in production: a new visitor gets the Opening-soon page first, noindex, axe clean", async ({
  page,
}) => {
  const violations: string[] = [];
  page.on("console", (m) => {
    if (m.text().includes("Content Security Policy")) violations.push(m.text());
  });

  // /nl/x.html: dotted paths go through the proxy too (the matcher does not skip them)
  for (const path of ["/", "/nl", "/fr/producten/paracetamol", "/en/account", "/nl/x.html"]) {
    // a new visitor each time: the page shows once a week per browser
    await page.context().clearCookies();
    const response = await page.goto(`${GATED}${path}`, { waitUntil: "networkidle" });
    expect(response?.status(), path).toBe(200);
    expect(page.url(), path).toBe(`${GATED}${path}`); // shown in place, no redirect
    expect(response?.headers()["x-robots-tag"], path).toBe("noindex, nofollow");
    await expect(page.getByRole("heading", { level: 1, name: "IGS-Pharma" })).toBeVisible();
  }
  // all four languages, each marked with its own lang
  for (const [lang, title] of [
    ["nl", "Binnenkort open"],
    ["fr", "Bientôt ouvert"],
    ["de", "Bald geöffnet"],
    ["en", "Opening soon"],
  ]) {
    await expect(
      page.locator(`section[lang="${lang}"]`).getByRole("heading", { name: title }),
    ).toBeVisible();
  }
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  // the logo loads while the gate is on (static assets are outside the proxy)
  const logo = page.getByRole("heading", { level: 1 }).getByRole("img");
  expect(await logo.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  // design tokens are applied
  const title = page.locator('section[lang="nl"] h2');
  expect(await title.evaluate((el) => getComputedStyle(el).color)).not.toBe("rgb(0, 0, 0)");
  // the favicons answer as images, not as the coming-soon page
  for (const [path, type] of [
    ["/favicon.ico", /image\//],
    ["/icon.svg", /image\/svg\+xml/],
    ["/apple-icon.png", /image\/png/],
  ] as const) {
    const icon = await page.request.get(`${GATED}${path}`);
    expect(icon.status(), path).toBe(200);
    expect(icon.headers()["content-type"], path).toMatch(type);
  }
  expect(violations).toEqual([]);

  const { violations: axe } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  const blocking = axe.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(blocking.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});

test("closed: health, the OS manifest and robots.txt stay reachable", async ({ request }) => {
  const live = await request.get(`${GATED}/api/health/live`);
  expect(live.status()).toBe(200);
  expect(await live.json()).toEqual({ status: "ok" });

  const manifest = await request.get(`${GATED}/.well-known/asafarim-app.json`);
  expect(manifest.status()).toBe(200);
  expect((await manifest.json()).id).toBeTruthy();

  const robots = await request.get(`${GATED}/robots.txt`);
  expect(await robots.text()).toMatch(/Disallow: \//);
});

test("SITE_GATE=off: the storefront is served, indexable", async ({ page, request }) => {
  const response = await page.goto(`${OPEN}/nl`);
  expect(response?.headers()["x-robots-tag"]).toBeUndefined();
  await expect(page.getByRole("heading", { level: 1, name: "IGS-Pharma" })).toBeVisible();
  await expect(page.getByText("Binnenkort open")).toHaveCount(0);
  expect(await (await request.get(`${OPEN}/robots.txt`)).text()).toMatch(/Allow: \//);
});

test("preview: once a week the Opening-soon page, then anyone looks around, up to payment", async ({
  page,
}) => {
  await page.context().clearCookies();
  await page.goto(`${GATED}/fr/search?q=aspirine`);
  // the link goes back to the page asked for, in each language
  await expect(page.getByTestId("preview-link-nl")).toHaveAttribute(
    "href",
    "/nl/search?q=aspirine",
  );
  await page.getByTestId("preview-link-nl").click();
  await page.waitForURL(`${GATED}/nl/search?q=aspirine`);
  await expect(page.getByTestId("preview-banner")).toContainText("2027");
  // seen this week: other pages show the shop at once
  const home = await page.goto(`${GATED}/nl`);
  expect(home?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  await expect(page.getByTestId("preview-banner")).toBeVisible();
  await expect(page.getByTestId("preview-link-nl")).toHaveCount(0);
  // the cart and checkout work up to payment (unit-tested; the smoke build has no cart); an order
  // page stays the Opening-soon page: no order exists before launch
  await page.goto(`${GATED}/nl/orders/00000000-0000-0000-0000-000000000000`);
  await expect(page.getByTestId("preview-banner")).toHaveCount(0);
  await expect(page.getByTestId("preview-link-nl")).toHaveAttribute("href", "/nl");
});

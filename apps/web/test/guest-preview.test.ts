// The preview before the shop opens, through the real proxy: everyone may look around, guest or
// signed in, cart and checkout included; no order is placed; the Opening-soon page comes first once a
// week.
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

await vi.hoisted(async () => {
  const { AsyncLocalStorage } = await import("node:async_hooks");
  Object.assign(globalThis, { AsyncLocalStorage });
});

import {
  OPENING_SOON_COOKIE,
  OPENING_SOON_TTL_S,
  PREVIEW_HEADER,
  RETURN_HEADER,
  isPageLoad,
  lookAroundHref,
  previewAllows,
} from "../src/preview";
import proxy, { COMING_SOON_PATH } from "../src/proxy";

// what the container sees behind the edge: never the public address
const BASE = "http://0.0.0.0:3000";
const SEEN = `${OPENING_SOON_COOKIE}=1`;
const SESSION = "__Secure-igs-c.session_token=token123.signature456";

function configure(env: Record<string, string> = {}) {
  vi.stubEnv("SITE_GATE", "coming-soon");
  vi.stubEnv("NEXT_PUBLIC_FEATURE_CUSTOMER_ACCOUNTS", "true");
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
}
afterEach(() => vi.unstubAllEnvs());

interface Init {
  readonly cookie?: string;
  readonly method?: string;
  readonly headers?: Record<string, string>;
}
const call = (path: string, init: Init = {}) => {
  const headers = new Headers(init.headers);
  if (init.cookie) headers.set("cookie", init.cookie);
  return proxy(new NextRequest(`${BASE}${path}`, { method: init.method ?? "GET", headers }));
};
const openingSoon = (res: Response) =>
  res.headers.get("x-middleware-rewrite") === `${BASE}${COMING_SOON_PATH}`;
const previewed = (res: Response) =>
  res.headers.get(`x-middleware-request-${PREVIEW_HEADER}`) === "1";
const setsSeen = (res: Response) =>
  (res.headers.get("set-cookie") ?? "").includes(`${OPENING_SOON_COOKIE}=1`);

describe("what the preview opens", () => {
  it("every page, the orders included, with any method", () => {
    vi.stubEnv("NEXT_PUBLIC_FEATURE_CUSTOMER_ACCOUNTS", "true");
    for (const path of [
      "/",
      "/nl",
      "/fr/c/pijn",
      "/en/p/1234567",
      "/de/search",
      "/nl/legal/terms",
      "/nl/account",
      "/nl/account/sign-in",
      "/en/account/security",
      "/nl/cart",
      "/cart",
      "/nl/cart/from-list",
      "/fr/checkout/x",
      "/en/orders/1",
      "/nl/orders/1/pay",
      "/nl/orders/1/test-payment",
      "/api/auth/sign-in/email",
      "/api/account/staff-session",
      "/api/promo/media/0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b",
    ]) {
      expect(previewAllows(path), path).toBe(true);
    }
    for (const path of [
      "/api/mobile/v1/products",
      "/api/webhooks/mollie",
      "/api/anything",
      "/api",
      "/.well-known/x",
    ]) {
      expect(previewAllows(path), path).toBe(false);
    }
    // signing in only while customer accounts are on
    vi.stubEnv("NEXT_PUBLIC_FEATURE_CUSTOMER_ACCOUNTS", "false");
    expect(previewAllows("/api/auth/sign-in/email")).toBe(false);
    expect(previewAllows("/nl/account")).toBe(true);
    // the promo videos do not depend on accounts; the rest of /api/promo stays closed
    expect(previewAllows("/api/promo/media/0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b")).toBe(true);
    expect(previewAllows("/api/promo")).toBe(false);
    expect(previewAllows("/api/promo/media")).toBe(false);
  });

  it("counts only real page loads, never prefetches, app-router fetches or actions", () => {
    const h = (init: Record<string, string> = {}) => new Headers(init);
    expect(isPageLoad("GET", "/nl", h())).toBe(true);
    expect(isPageLoad("GET", "/nl", h({ "sec-fetch-dest": "document" }))).toBe(true);
    expect(isPageLoad("HEAD", "/nl", h())).toBe(false);
    expect(isPageLoad("POST", "/nl", h())).toBe(false);
    expect(isPageLoad("GET", "/api/auth/session", h())).toBe(false);
    expect(isPageLoad("GET", "/nl", h({ rsc: "1" }))).toBe(false);
    expect(isPageLoad("GET", "/nl", h({ "next-router-prefetch": "1" }))).toBe(false);
    expect(isPageLoad("GET", "/nl", h({ "sec-purpose": "prefetch;prerender" }))).toBe(false);
    expect(isPageLoad("GET", "/nl", h({ purpose: "prefetch" }))).toBe(false);
    expect(isPageLoad("GET", "/nl", h({ "sec-fetch-dest": "image" }))).toBe(false);
  });

  it("links back to the page asked for, in each language, and never off the site or to the API", () => {
    expect(lookAroundHref("/fr/p/1234567", "nl")).toBe("/nl/p/1234567");
    expect(lookAroundHref("/nl/search?q=aspirine", "de")).toBe("/de/search?q=aspirine");
    expect(lookAroundHref("/", "fr")).toBe("/fr");
    expect(lookAroundHref("/en", "nl")).toBe("/nl");
    expect(lookAroundHref("/apixaban", "en")).toBe("/en/apixaban");
    expect(lookAroundHref("/nl/cart", "fr")).toBe("/fr/cart");
    expect(lookAroundHref("/nl/orders/1", "fr")).toBe("/fr/orders/1");
    expect(lookAroundHref("/api/orders", "fr")).toBe("/fr");
    // the Opening-soon page itself has no localized route
    expect(lookAroundHref("/coming-soon", "nl")).toBe("/nl");
    expect(lookAroundHref("/fr/coming-soon?x=1", "de")).toBe("/de");
    expect(lookAroundHref("//evil.example", "nl")).toBe("/nl");
    expect(lookAroundHref("/nl/../x", "nl")).toBe("/nl");
    expect(lookAroundHref(null, "en")).toBe("/en");
  });
});

describe("the proxy before the shop opens", () => {
  it("shows the Opening-soon page on the first page load of the week, and remembers it for a week", async () => {
    configure();
    const res = await call("/fr/p/1234567");
    expect(openingSoon(res)).toBe(true);
    expect(res.headers.get(`x-middleware-request-${RETURN_HEADER}`)).toBe("/fr/p/1234567");
    const set = (res.headers.get("set-cookie") ?? "").toLowerCase();
    expect(set).toContain(`${OPENING_SOON_COOKIE}=1`);
    expect(set).toContain(`max-age=${OPENING_SOON_TTL_S}`);
    expect(set).toContain("httponly");
    expect(set).toContain("secure");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("then shows the shop to everyone, guest or signed in, marked as a preview", async () => {
    configure();
    for (const cookie of [SEEN, `${SEEN}; ${SESSION}`]) {
      for (const path of ["/nl", "/fr/c/pijn", "/en/p/1234567", "/nl/account/sign-in"]) {
        const res = await call(path, { cookie });
        expect(openingSoon(res), path).toBe(false);
        expect(previewed(res), path).toBe(true);
        expect(setsSeen(res), path).toBe(false);
        expect(res.headers.get("x-robots-tag"), path).toBe("noindex, nofollow");
      }
    }
  });

  it("never spends the week's showing on a prefetch, an app-router fetch or a form post", async () => {
    configure();
    for (const init of [
      { headers: { rsc: "1" } },
      { headers: { "next-router-prefetch": "1", rsc: "1" } },
      { method: "POST", headers: { "next-action": "abc" } },
    ]) {
      const res = await call("/nl/account", init);
      expect(openingSoon(res)).toBe(false);
      expect(previewed(res)).toBe(true);
      expect(setsSeen(res)).toBe(false);
    }
  });

  it("lets anyone sign in or create an account", async () => {
    configure();
    const res = await call("/api/auth/sign-up/email", { method: "POST" });
    expect(openingSoon(res)).toBe(false);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("opens the cart and the checkout, forms included", async () => {
    configure();
    for (const path of ["/nl/cart", "/nl/checkout/x"]) {
      for (const method of ["GET", "POST"]) {
        const res = await call(path, { cookie: SEEN, method });
        expect(openingSoon(res), `${method} ${path}`).toBe(false);
        expect(previewed(res), `${method} ${path}`).toBe(true);
      }
    }
  });

  it("opens the order pages and the pay route, keeps other API routes and the app's API closed", async () => {
    configure();
    for (const path of ["/nl/orders/1", "/nl/orders/1/pay", "/nl/orders/1/test-payment"]) {
      const res = await call(path, { cookie: SEEN });
      expect(openingSoon(res), path).toBe(false);
      expect(previewed(res), path).toBe(true);
    }
    for (const path of ["/api/orders"]) {
      const res = await call(path, { cookie: SEEN });
      expect(openingSoon(res), path).toBe(true);
      // a closed page in mid-week never starts the week again
      expect(setsSeen(res), path).toBe(false);
    }
    expect((await call("/api/mobile/v1/products", { cookie: SEEN })).status).toBe(503);
  });

  it("ignores the preview and return headers a client sends", async () => {
    configure();
    const res = await call("/nl", { headers: { [PREVIEW_HEADER]: "1", [RETURN_HEADER]: "//x" } });
    expect(openingSoon(res)).toBe(true);
    expect(previewed(res)).toBe(false);
    expect(res.headers.get(`x-middleware-request-${RETURN_HEADER}`)).toBe("/nl");
  });

  it("with GUEST_PREVIEW=off, every page is the Opening-soon page again, seen or not", async () => {
    configure({ GUEST_PREVIEW: "off" });
    for (const path of ["/nl", "/nl/account"]) {
      const res = await call(path, { cookie: SEEN });
      expect(openingSoon(res), path).toBe(true);
      expect(previewed(res), path).toBe(false);
      expect(setsSeen(res), path).toBe(false);
    }
  });

  it("is no preview once the shop is open", async () => {
    vi.stubEnv("SITE_GATE", "off");
    vi.stubEnv("LAUNCH_CHECK", "report");
    const res = await call("/nl");
    expect(openingSoon(res)).toBe(false);
    expect(previewed(res)).toBe(false);
    expect(setsSeen(res)).toBe(false);
  });
});

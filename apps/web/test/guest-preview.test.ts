// The guest preview (igs-pharma#264) through the real proxy and its route: any visitor may look around
// the closed shop, never order, never reach account pages or the app's API, and a forged or expired
// cookie opens nothing.
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

await vi.hoisted(async () => {
  const { AsyncLocalStorage } = await import("node:async_hooks");
  Object.assign(globalThis, { AsyncLocalStorage });
});

import {
  PREVIEW_COOKIE,
  PREVIEW_HEADER,
  PREVIEW_PATH,
  PREVIEW_TTL_S,
  createPreview,
  previewAllows,
  signedInAllows,
  verifyPreview,
} from "../src/preview";
import proxy, { COMING_SOON_PATH } from "../src/proxy";

const BASE = "http://0.0.0.0:3000";
const SECRET = "s".repeat(40);

function configure(env: Record<string, string> = {}) {
  vi.stubEnv("SITE_GATE", "coming-soon");
  vi.stubEnv("AUTH_SECRET", SECRET);
  vi.stubEnv("NEXT_PUBLIC_FEATURE_CUSTOMER_ACCOUNTS", "true");
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
}
afterEach(() => vi.unstubAllEnvs());

const call = (path: string, cookie?: string, method = "GET") =>
  proxy(
    new NextRequest(`${BASE}${path}`, {
      method,
      headers: cookie ? { cookie: `${PREVIEW_COOKIE}=${cookie}` } : {},
    }),
  );
const closed = (res: Response) =>
  res.headers.get("x-middleware-rewrite") === `${BASE}${COMING_SOON_PATH}`;
const previewed = (res: Response) =>
  res.headers.get(`x-middleware-request-${PREVIEW_HEADER}`) === "1";

describe("the preview cookie", () => {
  it("verifies only what this server signed, until it ends", () => {
    const now = Date.now();
    const value = createPreview(SECRET, now);
    expect(verifyPreview(SECRET, value, now)).toBe(true);
    expect(verifyPreview(SECRET, value, now + PREVIEW_TTL_S * 1000 + 1000)).toBe(false);
    expect(verifyPreview("t".repeat(40), value, now)).toBe(false);
    expect(verifyPreview(null, value, now)).toBe(false);
    const [v, expires, sig] = value.split(".");
    // a later expiry with the old signature, or a far-future one, is refused
    expect(verifyPreview(SECRET, `${v}.${Number(expires) + 3600}.${sig}`, now)).toBe(false);
    expect(verifyPreview(SECRET, "v1.99999999999.abc", now)).toBe(false);
    expect(verifyPreview(SECRET, "garbage", now)).toBe(false);
  });

  it("allows browsing pages with GET or HEAD only", () => {
    for (const path of [
      "/",
      "/nl",
      "/fr/c/pijn",
      "/en/p/1234567",
      "/de/search",
      "/nl/legal/terms",
    ]) {
      expect(previewAllows(path, "GET"), path).toBe(true);
    }
    for (const path of [
      "/nl/cart",
      "/cart",
      "/fr/checkout/x",
      "/en/orders/1",
      "/nl/account",
      "/nl/account/orders",
      "/api/mobile/v1/products",
      "/api/anything",
      "/.well-known/x",
    ]) {
      expect(previewAllows(path, "GET"), path).toBe(false);
    }
    expect(previewAllows("/nl/p/1234567", "POST")).toBe(false);
  });
});

describe("the proxy with a guest preview", () => {
  it("shows the browsing pages, marked as a preview", async () => {
    configure();
    const cookie = createPreview(SECRET, Date.now());
    for (const path of ["/nl", "/fr/c/pijn", "/en/p/1234567"]) {
      const res = await call(path, cookie);
      expect(closed(res), path).toBe(false);
      expect(previewed(res), path).toBe(true);
      expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    }
  });

  it("never opens ordering, account pages, the app's API or a POST", async () => {
    configure();
    const cookie = createPreview(SECRET, Date.now());
    for (const path of ["/nl/cart", "/nl/checkout/x", "/nl/orders/1", "/nl/account"]) {
      expect(closed(await call(path, cookie)), path).toBe(true);
    }
    expect((await call("/api/mobile/v1/products", cookie)).status).toBe(503);
    expect(closed(await call("/nl/p/1234567", cookie, "POST"))).toBe(true);
  });

  it("opens nothing without a valid cookie, or when the preview is switched off", async () => {
    configure();
    expect(closed(await call("/nl"))).toBe(true);
    expect(closed(await call("/nl", "v1.123.forged"))).toBe(true);
    const cookie = createPreview(SECRET, Date.now());
    vi.stubEnv("GUEST_PREVIEW", "off");
    expect(closed(await call("/nl", cookie))).toBe(true);
  });

  it("ignores a preview header a client sends", async () => {
    configure();
    const res = await proxy(new NextRequest(`${BASE}/nl`, { headers: { [PREVIEW_HEADER]: "1" } }));
    expect(closed(res)).toBe(true);
    expect(previewed(res)).toBe(false);
  });

  it("lets a signed-in customer reach their account pages, in the preview frame", async () => {
    configure({ CUSTOMER_AUTH_MODE: "app-auth" });
    const signedIn = (path: string, extra = "", method = "GET") =>
      proxy(
        new NextRequest(`${BASE}${path}`, {
          method,
          headers: { cookie: `__Host-igs-c.sid=abc${extra}` },
        }),
      );
    // after signing in from the preview or the coming-soon page, with or without a preview cookie
    const cookie = createPreview(SECRET, Date.now());
    for (const path of ["/en/account", "/nl/account/profile", "/fr/account/security"]) {
      for (const extra of ["", `; ${PREVIEW_COOKIE}=${cookie}`]) {
        const res = await signedIn(path, extra);
        expect(closed(res), `${path}${extra}`).toBe(false);
        expect(previewed(res), `${path}${extra}`).toBe(true);
      }
    }
    // the account pages post their own forms
    expect(closed(await signedIn("/nl/account/profile", "", "POST"))).toBe(false);
    // the shop, ordering and the app's API stay as the gate decides
    for (const path of ["/nl", "/nl/cart", "/nl/checkout/x", "/nl/orders/1"]) {
      expect(closed(await signedIn(path)), path).toBe(true);
    }
    expect((await signedIn("/api/mobile/v1/products")).status).toBe(503);
  });

  it("keeps account pages closed without a session, or with the other sign-in's cookie", async () => {
    configure({ CUSTOMER_AUTH_MODE: "app-auth" });
    expect(closed(await call("/en/account"))).toBe(true);
    const res = await proxy(
      new NextRequest(`${BASE}/en/account`, {
        headers: { cookie: "__Secure-igs-c.session_token=abc" },
      }),
    );
    expect(closed(res)).toBe(true);
  });

  it("lets anyone reach the route that starts a preview", async () => {
    configure();
    const res = await call(`${PREVIEW_PATH}?locale=fr`);
    expect(closed(res)).toBe(false);
  });
});

describe("GET /api/preview", () => {
  const route = async () => (await import("../src/app/api/preview/route")).GET;

  it("sets the preview cookie and sends the browser to the shop in its language (relative)", async () => {
    configure();
    const res = await (await route())(new NextRequest(`${BASE}${PREVIEW_PATH}?locale=fr`));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/fr");
    const set = res.headers.get("set-cookie") ?? "";
    expect(set).toContain(`${PREVIEW_COOKIE}=v1.`);
    expect(set.toLowerCase()).toContain("httponly");
    expect(set.toLowerCase()).toContain("secure");
  });

  it("falls back to Dutch, and sets nothing when switched off", async () => {
    configure();
    const nl = await (await route())(new NextRequest(`${BASE}${PREVIEW_PATH}?locale=es`));
    expect(nl.headers.get("location")).toBe("/nl");
    vi.stubEnv("GUEST_PREVIEW", "off");
    const off = await (await route())(new NextRequest(`${BASE}${PREVIEW_PATH}?locale=fr`));
    expect(off.headers.get("location")).toBe("/");
    expect(off.headers.get("set-cookie")).toBeNull();
  });
});

describe("signedInAllows", () => {
  it("is the account pages only", () => {
    for (const ok of ["/account", "/en/account", "/nl/account/", "/de/account/orders/1"]) {
      expect(signedInAllows(ok), ok).toBe(true);
    }
    for (const no of ["/nl", "/nl/accounts", "/nl/cart", "/nl/orders/1", "/nl/p/account"]) {
      expect(signedInAllows(no), no).toBe(false);
    }
  });
});

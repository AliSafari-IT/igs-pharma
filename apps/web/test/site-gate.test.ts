// The storefront gate (igs-pharma#46, IGS-D4) in both modes, through the real proxy and robots route.
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

// next/experimental/testing/server needs the global `next start` installs before any Next module loads
await vi.hoisted(async () => {
  const { AsyncLocalStorage } = await import("node:async_hooks");
  Object.assign(globalThis, { AsyncLocalStorage });
});

import robots from "../src/app/robots";
import proxy, { COMING_SOON_PATH, config } from "../src/proxy";

const BASE = "http://localhost:3000";
const call = (path: string) => proxy(new NextRequest(`${BASE}${path}`));
const rewrittenTo = (res: Response) => res.headers.get("x-middleware-rewrite");

const PAGES = [
  "/",
  "/nl",
  "/fr/producten/x",
  "/de",
  "/en",
  "/apixaban",
  "/coming-soon",
  "/nl/x.html",
  "/index.php",
];
const OPEN = [
  "/api/health",
  "/api/health/live",
  "/api/csp-report",
  "/api/webhooks/mollie",
  "/.well-known/asafarim-app.json",
];

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("proxy matcher", () => {
  // Next's own matcher logic, the code `next start` runs to decide whether the proxy is invoked
  const matches = (path: string) => unstable_doesMiddlewareMatch({ config, url: `${BASE}${path}` });

  it("runs the proxy for every page, dotted paths included, and for API and well-known routes", async () => {
    for (const path of [...PAGES, ...OPEN, "/api", "/api/orders", "/.well-known/security.txt"]) {
      expect(matches(path), path).toBe(true);
    }
  });

  it("skips only Next.js internals and the root files that answer for themselves", async () => {
    for (const path of [
      "/_next/static/chunks/a.js",
      "/_vercel/insights",
      "/robots.txt",
      "/favicon.ico",
      "/icon.svg",
      "/apple-icon.png",
    ]) {
      expect(matches(path), path).toBe(false);
    }
  });
});

describe("SITE_GATE=coming-soon", () => {
  it("answers every page with the coming-soon page in place, noindex and uncached", async () => {
    vi.stubEnv("SITE_GATE", "coming-soon");
    for (const path of PAGES) {
      const res = await call(path);
      expect(rewrittenTo(res), path).toBe(`${BASE}${COMING_SOON_PATH}`);
      expect(res.headers.get("location"), path).toBeNull(); // no redirect to follow
      expect(res.headers.get("x-robots-tag"), path).toBe("noindex, nofollow");
      expect(res.headers.get("cache-control"), path).toBe("no-store");
      expect(res.headers.get("content-security-policy"), path).toContain("default-src 'self'");
    }
  });

  it("closes API routes it does not list (fail closed for routes added later)", async () => {
    vi.stubEnv("SITE_GATE", "coming-soon");
    expect(rewrittenTo(await call("/api/orders"))).toBe(`${BASE}${COMING_SOON_PATH}`);
    expect(rewrittenTo(await call("/api/healthz"))).toBe(`${BASE}${COMING_SOON_PATH}`);
  });

  it("answers the Android app's API with a JSON 503 'coming_soon', no data, noindex and uncached", async () => {
    vi.stubEnv("SITE_GATE", "coming-soon");
    for (const path of [
      "/api/mobile/v1/products",
      "/api/mobile/v1/products/1234567",
      "/api/mobile/v1/categories",
      "/api/mobile/v1/pharmacy",
    ]) {
      const res = await call(path);
      expect(rewrittenTo(res), path).toBeNull();
      expect(res.headers.get("x-middleware-next"), path).toBeNull();
      expect(res.status, path).toBe(503);
      expect(await res.json(), path).toEqual({ error: "coming_soon" });
      expect(res.headers.get("x-robots-tag"), path).toBe("noindex, nofollow");
      expect(res.headers.get("cache-control"), path).toBe("no-store");
    }
    // only the prefix with its slash: a look-alike gets the page like any other closed URL
    expect(rewrittenTo(await call("/api/mobilex"))).toBe(`${BASE}${COMING_SOON_PATH}`);
  });

  it("keeps health, the OS manifest and CSP reports reachable, still noindex", async () => {
    vi.stubEnv("SITE_GATE", "coming-soon");
    for (const path of OPEN) {
      const res = await call(path);
      expect(rewrittenTo(res), path).toBeNull();
      expect(res.headers.get("x-middleware-next"), path).toBe("1");
      expect(res.headers.get("x-robots-tag"), path).toBe("noindex, nofollow");
    }
  });

  it("robots.txt disallows everything", async () => {
    vi.stubEnv("SITE_GATE", "coming-soon");
    expect((await robots()).rules).toEqual({ userAgent: "*", disallow: "/" });
  });

  it("is the default in production when SITE_GATE is unset", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SITE_GATE", "");
    expect(rewrittenTo(await call("/nl"))).toBe(`${BASE}${COMING_SOON_PATH}`);
    expect((await robots()).rules).toEqual({ userAgent: "*", disallow: "/" });
  });
});

describe("SITE_GATE=off", () => {
  it("serves the storefront as before: locale routing, no noindex", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SITE_GATE", "off");
    // the owner has not answered #238 yet: production would refuse to open (see below)
    vi.stubEnv("LAUNCH_CHECK", "report");
    const root = await call("/");
    expect(rewrittenTo(root) ?? "").not.toContain(COMING_SOON_PATH);
    expect(root.headers.get("location")).toBe(`${BASE}/nl`);
    expect(root.headers.get("x-robots-tag")).toBeNull();
    // /coming-soon is not a storefront page: it gets a locale like any other unknown path
    expect((await call("/coming-soon")).headers.get("location")).toBe(`${BASE}/nl/coming-soon`);
    expect((await call("/api/health/live")).headers.get("x-middleware-next")).toBe("1");
    expect((await call("/api/mobile/v1/products")).headers.get("x-middleware-next")).toBe("1");
    expect((await robots()).rules).toEqual({ userAgent: "*", allow: "/" });
  });
});

describe("SITE_GATE=off while launch items are missing (igs-pharma#238)", () => {
  it("is refused in production by default: every page stays the coming-soon page, robots disallow", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SITE_GATE", "off");
    vi.stubEnv("LAUNCH_CHECK", "");
    for (const path of PAGES) {
      const res = await call(path);
      expect(rewrittenTo(res), path).toBe(`${BASE}${COMING_SOON_PATH}`);
      expect(res.headers.get("x-robots-tag"), path).toBe("noindex, nofollow");
    }
    // the Android app stays closed too; health stays reachable
    expect((await call("/api/mobile/v1/products")).status).toBe(503);
    expect((await call("/api/health/live")).headers.get("x-middleware-next")).toBe("1");
    expect((await robots()).rules).toEqual({ userAgent: "*", disallow: "/" });
  });

  it("is refused anywhere with LAUNCH_CHECK=enforce", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SITE_GATE", "off");
    vi.stubEnv("LAUNCH_CHECK", "enforce");
    expect(rewrittenTo(await call("/nl"))).toBe(`${BASE}${COMING_SOON_PATH}`);
  });

  it("opens outside production by default (local development)", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SITE_GATE", "off");
    vi.stubEnv("LAUNCH_CHECK", "");
    expect(rewrittenTo(await call("/nl")) ?? "").not.toContain(COMING_SOON_PATH);
  });
});

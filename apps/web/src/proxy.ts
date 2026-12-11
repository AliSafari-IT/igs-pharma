import createMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";

import { appEnv, cspEnv, cspReportingEnabled, parseEnvFor } from "@igs/config";
import { routing } from "@igs/i18n/routing";
import { CSP_REPORT_PATH, buildSecurityHeaders, generateNonce } from "@igs/security-headers";

import { currentStorefrontGate } from "./launch-gate";
import {
  OPENING_SOON_COOKIE,
  OPENING_SOON_COOKIE_OPTIONS,
  PREVIEW_HEADER,
  RETURN_HEADER,
  guestPreviewEnabled,
  isPageLoad,
  previewAllows,
} from "./preview";

const handleI18nRouting = createMiddleware(routing);

/** CSP_REPORTING (T-013): parsed once per process; reporting is off in `next dev` by default. */
let reporting: boolean | undefined;
function reportOptions(): { reportPath?: string } {
  reporting ??= cspReportingEnabled(parseEnvFor(appEnv.extend(cspEnv.shape)));
  return reporting ? { reportPath: CSP_REPORT_PATH } : {};
}

/** The internal route of the "coming soon" page (`src/app/coming-soon`); reachable only by rewrite. */
export const COMING_SOON_PATH = "/coming-soon";

/** The read-only routes of the Android app (`src/app/api/mobile`); closed while the shop is not open. */
export const MOBILE_API_PREFIX = "/api/mobile/";

/**
 * What stays reachable while the storefront is closed (igs-pharma#46, IGS-D4): health checks, the
 * ASafariM OS manifest and CSP reports. `/robots.txt` is outside the matcher and answers
 * "disallow everything" itself while the gate is on (`src/app/robots.ts`).
 */
function isOpenPath(pathname: string): boolean {
  return (
    pathname === "/api/health" ||
    pathname.startsWith("/api/health/") ||
    pathname === "/api/csp-report" ||
    // Mollie's server calls it, never with a session cookie (igs-pharma#116)
    pathname === "/api/webhooks/mollie" ||
    pathname === "/.well-known/asafarim-app.json"
  );
}

/**
 * Next 16 proxy: per-request CSP nonce + security headers (T-011, D-031), then next-intl locale routing.
 * Next reads the nonce from the request's Content-Security-Policy header and stamps it on its own
 * <script> tags; `x-nonce` exposes it to server components (headers()) for any script they render.
 * Security note: authorization is NEVER enforced here — only in server actions / route handlers (D-005).
 * The site gate is not authorization either: it keeps an unfinished storefront out of search indexes
 * and shows it as a preview (`SITE_GATE`, on by default in production; `preview.ts`): everyone may
 * look around, nobody may order, and the Opening-soon page comes first once a week. `SITE_GATE=off`
 * does not open the shop while an owner-only launch item is missing (igs-pharma#238, `LAUNCH_CHECK`, `launch-gate.ts`).
 */
export default async function proxy(request: NextRequest) {
  const nonce = generateNonce();
  const headers = buildSecurityHeaders({
    nonce,
    app: "web",
    isDev: parseEnvFor(appEnv).NODE_ENV === "development",
    ...reportOptions(),
  });

  // next-intl copies request.headers into the request it forwards (next/rewrite)
  request.headers.set("x-nonce", nonce);
  request.headers.set("content-security-policy", headers["content-security-policy"] ?? "");

  // a client never sets these: they are added below
  request.headers.delete(PREVIEW_HEADER);
  request.headers.delete(RETURN_HEADER);

  const { pathname } = request.nextUrl;
  const gated = (await currentStorefrontGate()).closed;
  const preview = gated && guestPreviewEnabled();

  let response: NextResponse;
  let openingSoonShown = false;
  if (gated && isOpenPath(pathname)) {
    response = NextResponse.next({ request });
  } else if (gated && pathname.startsWith(MOBILE_API_PREFIX)) {
    // the Android app reads JSON: it gets a code it can show as "opens soon", and still no data
    response = NextResponse.json({ error: "coming_soon" }, { status: 503 });
  } else if (
    gated &&
    (!preview ||
      !previewAllows(pathname) ||
      (isPageLoad(request.method, pathname, request.headers) &&
        !request.cookies.has(OPENING_SOON_COOKIE)))
  ) {
    // the static page in place (no redirect: nothing to follow or index): with the preview off, for
    // ordering and closed API routes, and on the first page load of the week
    // only a showing that was due starts a new week: an order page in mid-week never renews it
    openingSoonShown =
      preview &&
      isPageLoad(request.method, pathname, request.headers) &&
      !request.cookies.has(OPENING_SOON_COOKIE);
    if (preview) request.headers.set(RETURN_HEADER, `${pathname}${request.nextUrl.search}`);
    response = NextResponse.rewrite(new URL(COMING_SOON_PATH, request.url), { request });
  } else if (
    pathname.startsWith("/.well-known/") ||
    pathname === "/api" ||
    pathname.startsWith("/api/")
  ) {
    // locale-free: never redirected to /nl/…
    if (preview) request.headers.set(PREVIEW_HEADER, "1");
    response = NextResponse.next({ request });
  } else {
    if (preview) request.headers.set(PREVIEW_HEADER, "1");
    response = handleI18nRouting(request);
  }
  // seen this week: the next page loads show the preview itself
  if (openingSoonShown) {
    response.cookies.set({ name: OPENING_SOON_COOKIE, value: "1", ...OPENING_SOON_COOKIE_OPTIONS });
  }
  for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
  if (gated) {
    response.headers.set("x-robots-tag", "noindex, nofollow");
    // the gate is switched by configuration: a cache must not keep serving either state
    if (!isOpenPath(pathname)) response.headers.set("cache-control", "no-store");
  }
  return response;
}

export const config = {
  // Every path except Next.js internals and the root files that answer for themselves: robots.txt
  // (`src/app/robots.ts`, gate-aware) and the icons (favicon.ico, icon.svg, apple-icon.png).
  // Dotted paths are NOT excluded wholesale, so a URL such as /nl/x.html still gets the security
  // headers and the site gate. A file added to `public/` must be listed here, or the gate answers it
  // with the coming-soon page.
  matcher: ["/((?!_next/|_vercel/|robots\\.txt$|favicon\\.ico$|icon\\.svg$|apple-icon\\.png$).*)"],
};

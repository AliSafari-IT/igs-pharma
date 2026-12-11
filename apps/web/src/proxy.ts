import createMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";

import { appEnv, cspEnv, cspReportingEnabled, getFeatureFlags, parseEnvFor } from "@igs/config";
import { routing } from "@igs/i18n/routing";
import { CSP_REPORT_PATH, buildSecurityHeaders, generateNonce } from "@igs/security-headers";

import {
  EARLY_ACCESS_HEADER,
  GATE_HEADER,
  PASS_COOKIE,
  PASS_PATH,
  RETURN_HEADER,
  passSecret,
  sessionCookieValue,
  verifyPass,
} from "./early-access";
import { currentStorefrontGate } from "./launch-gate";
import {
  PREVIEW_COOKIE,
  PREVIEW_HEADER,
  PREVIEW_PATH,
  guestPreviewEnabled,
  previewAllows,
  signedInAllows,
  verifyPreview,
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

/** The read-only routes of the Android app (`src/app/api/mobile`); closed like the rest by the gate. */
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
    // Mollie's server calls it, never with a session or pass cookie (igs-pharma#116)
    pathname === "/api/webhooks/mollie" ||
    pathname === "/.well-known/asafarim-app.json" ||
    // starts a guest preview (#264); it checks the gate and GUEST_PREVIEW itself
    pathname === PREVIEW_PATH
  );
}

/**
 * The one place that decides whether a request gets past the closed storefront: the few open paths,
 * or a request holding a valid early-access pass (igs-pharma#199).
 * `passed` is only ever true after the cookie's signature and expiry were checked.
 */
function passesGate(pathname: string, passed: boolean): boolean {
  return passed || isOpenPath(pathname);
}

const LOCALE_PREFIX = `(?:/(?:${routing.locales.join("|")}))?`;
/** The early-access page and the sign-in pages a visitor needs to reach it, with or without a locale. */
const EARLY_ACCESS_PAGES = new RegExp(
  `^${LOCALE_PREFIX}/(?:early-access|account/(?:sign-in|sign-up|verify-email|forgot-password|reset-password))/?$`,
);

/**
 * What a visitor WITHOUT a pass may still reach while the shop is closed (igs-pharma#199), so they can
 * sign in and ask for early access: those pages (rendered in a frame that shows nothing of the shop),
 * the customer sign-in API and the pass route. Only while customer accounts are switched on; otherwise
 * they are closed like everything else.
 */
export function isEarlyAccessPath(pathname: string): boolean {
  if (!getFeatureFlags().customerAccounts) return false;
  return (
    pathname === PASS_PATH || pathname.startsWith("/api/auth/") || EARLY_ACCESS_PAGES.test(pathname)
  );
}

/**
 * Next 16 proxy: per-request CSP nonce + security headers (T-011, D-031), then next-intl locale routing.
 * Next reads the nonce from the request's Content-Security-Policy header and stamps it on its own
 * <script> tags; `x-nonce` exposes it to server components (headers()) for any script they render.
 * Security note: authorization is NEVER enforced here — only in server actions / route handlers (D-005).
 * The site gate is not authorization either: it keeps an unfinished storefront out of view and out of
 * search indexes (`SITE_GATE`, on by default in production). `SITE_GATE=off` does not open it while
 * an owner-only launch item is missing (igs-pharma#238, `LAUNCH_CHECK`, `launch-gate.ts`).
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

  // a client never sets these: they are added below, and only after the cookie verified
  request.headers.delete(EARLY_ACCESS_HEADER);
  request.headers.delete(GATE_HEADER);
  request.headers.delete(RETURN_HEADER);
  request.headers.delete(PREVIEW_HEADER);

  const { pathname } = request.nextUrl;
  const gated = (await currentStorefrontGate()).closed;
  const now = Date.now();

  let response: NextResponse;
  // igs-pharma#199: a pass is only worth anything with the session cookie it was issued for
  // only while customer accounts are on: without them nobody can be signed in to hold a pass
  const pass =
    gated && getFeatureFlags().customerAccounts
      ? verifyPass(
          passSecret(process.env),
          request.cookies.get(PASS_COOKIE)?.value,
          sessionCookieValue((name) => request.cookies.get(name)?.value),
          now,
        )
      : null;
  const early = pass?.fresh === true;
  // #264: a guest preview opens the browsing pages only (no account, no ordering, no POST)
  const preview =
    gated &&
    !early &&
    guestPreviewEnabled() &&
    verifyPreview(passSecret(process.env), request.cookies.get(PREVIEW_COOKIE)?.value, now) &&
    previewAllows(pathname, request.method);
  const navigation = request.method === "GET" || request.method === "HEAD";
  if (gated && !isOpenPath(pathname) && pathname.startsWith(MOBILE_API_PREFIX)) {
    // the Android app reads JSON: it gets a code it can show as "opens soon", and still no data. A
    // browser pass does not open it (#199, decision 1)
    response = NextResponse.json({ error: "coming_soon" }, { status: 503 });
  } else if (gated && !passesGate(pathname, early) && isEarlyAccessPath(pathname)) {
    // the way in (#199): reachable, in a frame that shows nothing of the shop
    request.headers.set(GATE_HEADER, "closed");
    response = pathname.startsWith("/api/")
      ? NextResponse.next({ request })
      : handleI18nRouting(request);
  } else if (gated && !early && pass && navigation && !pathname.startsWith("/api/")) {
    // a pass that ran out (#199): the pass route re-checks the grant in the database and answers in
    // place of the page: a fresh pass and a 303 back to this very URL, or the early-access page.
    // Only someone who held a pass gets this. A rewrite, not a redirect: the proxy cannot send a
    // relative Location, and one built from `request.url` would carry the container's address
    request.headers.set(RETURN_HEADER, `${pathname}${request.nextUrl.search}`);
    response = NextResponse.rewrite(new URL(PASS_PATH, request.url), { request });
  } else if (preview) {
    request.headers.set(PREVIEW_HEADER, "1");
    response = handleI18nRouting(request);
  } else if (
    gated &&
    !early &&
    getFeatureFlags().customerAccounts &&
    sessionCookieValue((name) => request.cookies.get(name)?.value) !== null &&
    signedInAllows(pathname)
  ) {
    // a signed-in customer reaches their own account pages while the shop is closed (after signing in
    // from the preview or the coming-soon page they land on /account), in the preview frame: the
    // banner, and no cart. Cart, checkout and the shop itself stay as the gate decides
    request.headers.set(PREVIEW_HEADER, "1");
    response = handleI18nRouting(request);
  } else if (gated && !passesGate(pathname, early)) {
    // every other URL renders the static page in place (no redirect: nothing to follow or index)
    response = NextResponse.rewrite(new URL(COMING_SOON_PATH, request.url), { request });
  } else if (
    pathname.startsWith("/.well-known/") ||
    pathname === "/api" ||
    pathname.startsWith("/api/")
  ) {
    // locale-free: never redirected to /nl/…
    response = NextResponse.next({ request });
  } else {
    if (early) request.headers.set(EARLY_ACCESS_HEADER, "1");
    response = handleI18nRouting(request);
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

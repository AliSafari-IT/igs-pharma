import { getFeatureFlags, guestPreviewEnv } from "@igs/config";

import { safeReturnPath } from "./request-helpers";
import { STAFF_SESSION_PATH } from "./staff-session";

/**
 * The preview of the shop before it opens. While the storefront is closed (`SITE_GATE`, the launch
 * check), EVERY visitor, guest or signed in, uses the shop as it will be: the browsing pages,
 * signing in and the account pages, the cart and the checkout, with a banner saying the shop is not
 * operational yet. Only placing the order is refused (the checkout action: payments are not active
 * yet), so the order pages and the pay route stay closed, and so does the Android app's API.
 *
 * The "Opening soon" page is shown once a week: a page load in a browser that has not seen it for
 * `OPENING_SOON_TTL_S` gets it in place of the page asked for, with a link back to that page, and the
 * cookie that keeps it away for the next week. The cookie names nobody and opens nothing: everyone
 * may see the preview anyway, so it is not signed.
 *
 * `GUEST_PREVIEW=off` closes the preview: every page is the Opening-soon page again, without a link.
 * The preview is a VISIBILITY switch, never authorization (every page and action checks the session
 * and permissions itself).
 */

/** The browser has seen the Opening-soon page this week. */
export const OPENING_SOON_COOKIE = "igs_opening_soon_seen";
/** How long the Opening-soon page stays away once seen: a week. */
export const OPENING_SOON_TTL_S = 7 * 24 * 60 * 60;

export const OPENING_SOON_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
  maxAge: OPENING_SOON_TTL_S,
} as const;

/**
 * Set by the proxy on the request it forwards while the shop is in preview, so pages show the preview
 * banner and hide ordering. The proxy deletes any value the client sent.
 */
export const PREVIEW_HEADER = "x-igs-preview";
/**
 * Set by the proxy when it answers with the Opening-soon page: the URL the browser asked for, so the
 * page can link back to it. The proxy deletes any value the client sent; the page checks it anyway.
 */
export const RETURN_HEADER = "x-igs-return";

/**
 * Whether the shop may be previewed before it opens (`GUEST_PREVIEW`: on unless "off"). A value that
 * is neither counts as off: a typo never keeps it on after someone meant to switch it off.
 */
export function guestPreviewEnabled(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  const parsed = guestPreviewEnv.safeParse({ GUEST_PREVIEW: env["GUEST_PREVIEW"] });
  return parsed.success && parsed.data.GUEST_PREVIEW !== "off";
}

const LOCALES = ["nl", "fr", "de", "en"] as const;
const LOCALE_PREFIX = `(?:/(?:${LOCALES.join("|")}))?`;
/** The promo videos (igs-pharma#268), read by the "What's new" modal. */
const PROMO_MEDIA_PREFIX = "/api/promo/media/";

/** No order exists before the shop opens: its pages and the pay route stay closed. */
const CLOSED_FOR_PREVIEW = new RegExp(`^${LOCALE_PREFIX}/orders(?:/|$)`);

/**
 * Whether the preview opens `pathname`: every page but the orders (any method: signing in, the
 * account pages, the cart and the checkout post forms), and of the API the promo videos (the "What's
 * new" modal shows in the preview too; the route answers only the videos of a live promo), plus signing
 * in and the staff-session route while customer accounts are switched on. Every other API route stays
 * closed, also one added later (fail closed).
 */
export function previewAllows(pathname: string): boolean {
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    if (pathname.startsWith(PROMO_MEDIA_PREFIX)) return true;
    if (!getFeatureFlags().customerAccounts) return false;
    return pathname.startsWith("/api/auth/") || pathname === STAFF_SESSION_PATH;
  }
  if (pathname.startsWith("/.well-known/")) return false;
  return !CLOSED_FOR_PREVIEW.test(pathname);
}

/**
 * Whether a request is a page load the Opening-soon page may answer: a GET for a page, not an API
 * call, a prefetch or a client-side navigation of the app router (those expect the page's own data,
 * and must never use up the week's showing).
 */
export function isPageLoad(method: string, pathname: string, headers: Headers): boolean {
  if (method !== "GET") return false;
  if (pathname === "/api" || pathname.startsWith("/api/") || pathname.startsWith("/.well-known/")) {
    return false;
  }
  if (headers.has("rsc") || headers.has("next-router-prefetch") || headers.has("next-action")) {
    return false;
  }
  if (/prefetch/i.test(`${headers.get("purpose") ?? ""} ${headers.get("sec-purpose") ?? ""}`)) {
    return false;
  }
  const dest = headers.get("sec-fetch-dest");
  return dest === null || dest === "document";
}

/**
 * Where the Opening-soon page's "Look around the shop" link of `locale` goes: the page the visitor
 * asked for (`returnPath`, as the proxy passed it), in that language. The home page in that language
 * when it was nothing safe, or a page the preview does not open (an order).
 */
export function lookAroundHref(returnPath: string | null | undefined, locale: string): string {
  const home = `/${locale}`;
  const safe = safeReturnPath(returnPath);
  const queryAt = safe.indexOf("?");
  const path = queryAt === -1 ? safe : safe.slice(0, queryAt);
  const query = queryAt === -1 ? "" : safe.slice(queryAt);
  if (/^\/(?:api|\.well-known)(?:\/|$)/.test(path)) return home;
  const rest = path.replace(new RegExp(`^/(?:${LOCALES.join("|")})(?=/|$)`), "").replace(/\/$/, "");
  // the Opening-soon page itself has no localized route (it would be a 404): the home page instead
  if (/^\/coming-soon(?:\/|$)/.test(rest)) return home;
  const target = `${home}${rest}`;
  if (!previewAllows(target)) return home;
  return `${target}${query}`;
}

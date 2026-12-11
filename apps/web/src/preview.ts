import { createHmac, timingSafeEqual } from "node:crypto";

import { guestPreviewEnv } from "@igs/config";

/**
 * The guest preview (igs-pharma#264). While the storefront is closed, the coming-soon page lets ANY
 * visitor look around the shop without an account: `/api/preview` sets this cookie, and the proxy then
 * shows the browsing pages (home, categories, products, search, legal pages) with a banner saying the
 * shop is not operational yet. Everything that orders or holds personal data stays closed for it:
 * cart, checkout, orders, account pages, the app's API, and every non-GET request.
 *
 * Like the early-access pass it is a VISIBILITY switch, never authorization. It names nobody and
 * holds no data: an expiry, signed with `AUTH_SECRET` under its own label (it can never pass for an
 * early-access pass). `GUEST_PREVIEW=off` switches the offer off; existing cookies then open nothing.
 * Rotating `AUTH_SECRET` ends every preview.
 */

export const PREVIEW_COOKIE = "igs_preview";
/** Where the preview is started (`src/app/api/preview/route.ts`). */
export const PREVIEW_PATH = "/api/preview";
/** How long one preview lasts. */
export const PREVIEW_TTL_S = 7 * 24 * 60 * 60;
/**
 * Set by the proxy on the request it forwards, only after the cookie verified, so pages show the
 * preview banner and hide ordering. The proxy deletes any value the client sent.
 */
export const PREVIEW_HEADER = "x-igs-preview";

export const PREVIEW_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
  maxAge: PREVIEW_TTL_S,
} as const;

/**
 * Whether the coming-soon page offers the guest preview (`GUEST_PREVIEW`: on unless "off"). A value
 * that is neither counts as off: a typo never keeps it on after someone meant
 * to switch it off.
 */
export function guestPreviewEnabled(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  const parsed = guestPreviewEnv.safeParse({ GUEST_PREVIEW: env["GUEST_PREVIEW"] });
  return parsed.success && parsed.data.GUEST_PREVIEW !== "off";
}

const VERSION = "v1";

function sign(secret: string, expires: number): Buffer {
  return createHmac("sha256", secret).update(`igs-guest-preview/${VERSION}/${expires}`).digest();
}

/** A new preview cookie value, ending `PREVIEW_TTL_S` after `now` (milliseconds). */
export function createPreview(secret: string, now: number): string {
  const expires = Math.floor(now / 1000) + PREVIEW_TTL_S;
  return `${VERSION}.${expires}.${sign(secret, expires).toString("base64url")}`;
}

/** Whether `value` is a preview this server signed and that has not ended. Never throws. */
export function verifyPreview(
  secret: string | null,
  value: string | undefined,
  now: number,
): boolean {
  if (!secret || !value || value.length > 200) return false;
  const parts = value.split(".");
  if (parts.length !== 3 || parts[0] !== VERSION) return false;
  const [, expiresText = "", signature = ""] = parts;
  if (!/^\d{1,12}$/.test(expiresText)) return false;
  const expires = Number(expiresText);
  if (expires * 1000 <= now || expires * 1000 > now + PREVIEW_TTL_S * 1000 + 60_000) return false;
  const given = Buffer.from(signature, "base64url");
  const expected = sign(secret, expires);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const LOCALE_PREFIX = "(?:/(?:nl|fr|de|en))?";
/**
 * The pages a guest preview never opens: ordering and the customer's own pages (they need an account
 * and, once open, a real shop). The early-access and sign-in pages are reached through their own path.
 */
const CLOSED_FOR_PREVIEW = new RegExp(`^${LOCALE_PREFIX}/(?:cart|checkout|orders|account)(?:/|$)`);

/** The customer's own pages: `/account` and below (the sign-in pages are reached through their own path). */
const ACCOUNT_PAGES = new RegExp(`^${LOCALE_PREFIX}/account(?:/|$)`);

/**
 * Whether a SIGNED-IN customer may see `pathname` while the shop is closed: their own account pages,
 * in the preview frame (banner, no cart). Any method: the account pages post their own forms (Server
 * Actions), which check the session and permissions themselves. The proxy only sees that a session
 * cookie is there, not that it is valid: an invalid one gets the page's own "sign in" redirect, so
 * this opens nothing but the frame (visibility, never authorization).
 */
export function signedInAllows(pathname: string): boolean {
  return ACCOUNT_PAGES.test(pathname);
}

/** Whether a guest preview may see `pathname` with this method: browsing pages, GET or HEAD only. */
export function previewAllows(pathname: string, method: string): boolean {
  if (method !== "GET" && method !== "HEAD") return false;
  if (pathname === "/api" || pathname.startsWith("/api/")) return false;
  if (pathname.startsWith("/.well-known/")) return false;
  return !CLOSED_FOR_PREVIEW.test(pathname);
}

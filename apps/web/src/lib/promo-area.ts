/**
 * The storefront's "What's new" promo (igs-pharma#268), kept free of React and Next so it is
 * unit-tested: where the modal may appear, where its button goes, and how a video is read in ranges.
 */

/** The browser's memory of what it has seen: a version number, nothing about the person. */
export const PROMO_SEEN_KEY = "igs-promo-seen";

/**
 * Pages (the path below the locale, with its query) that never show the promo: the cart, checkout and
 * payment, orders, and everything of an account or the way into a closed shop. A modal must never sit
 * between a customer and paying.
 */
const QUIET_AREAS = ["/cart", "/checkout", "/orders", "/account", "/early-access"] as const;

export function promoAllowedOnPath(path: string): boolean {
  const pathname = path.split(/[?#]/, 1)[0] ?? "";
  return !QUIET_AREAS.some((area) => pathname === area || pathname.startsWith(`${area}/`));
}

/**
 * Where the button goes. A site path from the back-office (`/search`) gets the visitor's language in
 * front; a path that already names one of the shop's languages, and an https link, stay as they are.
 */
export function promoHref(href: string, locale: string, locales: readonly string[]): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const first = href.split(/[/?#]/)[1];
  if (first && locales.includes(first)) return href;
  return href === "/" ? `/${locale}` : `/${locale}${href}`;
}

export type ByteRange = { readonly start: number; readonly end: number };

/**
 * One `Range: bytes=…` header against a file of `size` bytes. `null`: no (usable) range header, answer
 * with the whole file; `"unsatisfiable"`: 416. Multiple ranges are not served (the whole file answers).
 */
export function parseByteRange(
  header: string | null,
  size: number,
): ByteRange | "unsatisfiable" | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? "");
  if (!match || (match[1] === "" && match[2] === "")) return null;
  if (size < 1) return "unsatisfiable";
  if (match[1] === "") {
    const length = Number(match[2]);
    if (!Number.isSafeInteger(length) || length < 1) return "unsatisfiable";
    return { start: Math.max(0, size - length), end: size - 1 };
  }
  const start = Number(match[1]);
  const end = match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1);
  if (!Number.isSafeInteger(start) || start >= size || end < start) return "unsatisfiable";
  return { start, end };
}

/** At most this much goes in one answer to a range request; the player asks for the rest as it plays. */
export const PROMO_CHUNK_BYTES = 4 * 1024 * 1024;

import { authEnv } from "@igs/config";

/**
 * Small request helpers shared by the proxy, route handlers and pages. Pure: no Next, no database.
 */

/**
 * The customer session cookie of the CURRENT sign-in (`CUSTOMER_AUTH_MODE`): Better Auth's
 * `igs-c.session_token` (`__Secure-` prefixed over https), or app-auth's `igs-c.sid` (`__Host-`
 * prefixed over https). Only the current mode's cookie counts: a leftover cookie of the other one is
 * no session.
 */
export function customerSessionCookies(
  mode: string | undefined = process.env["CUSTOMER_AUTH_MODE"],
): readonly string[] {
  return mode === "app-auth"
    ? ["__Host-igs-c.sid", "igs-c.sid"]
    : ["__Secure-igs-c.session_token", "igs-c.session_token"];
}

/**
 * The signing secret (`AUTH_SECRET`), or `null` when it is missing or too short: then nothing signed with it
 * is issued or accepted (fails closed, never an error that would take the storefront down).
 */
export function signingSecret(env: Readonly<Record<string, string | undefined>>): string | null {
  const parsed = authEnv.shape.AUTH_SECRET.safeParse(env["AUTH_SECRET"]);
  return parsed.success ? parsed.data : null;
}

/** Characters a path segment or query may carry as they are: unreserved, sub-delims, `%XX`. */
const SEGMENT = /^(?:[A-Za-z0-9._~!$&'()*+,;=:@-]|%[0-9A-Fa-f]{2})+$/;
const QUERY = /^(?:[A-Za-z0-9._~!$&'()*+,;=:@/?-]|%[0-9A-Fa-f]{2})*$/;

/**
 * A storefront URL the visitor asked for, safe to link or redirect to (`/nl`,
 * `/fr/p/123`, `/nl/search?q=…`, percent-encoded segments included). Never an address, a
 * protocol-relative `//host`, a backslash trick, a fragment, or a dot segment, also once decoded
 * (`%2e%2e`, `%2f`). Anything else is the home page.
 */
export function safeReturnPath(value: string | null | undefined): string {
  if (typeof value !== "string" || value.length > 500 || !value.startsWith("/")) return "/";
  const queryAt = value.indexOf("?");
  const path = queryAt === -1 ? value : value.slice(0, queryAt);
  const query = queryAt === -1 ? "" : value.slice(queryAt + 1);
  if (!QUERY.test(query)) return "/";
  if (path === "/") return value;
  const segments = path.slice(1).split("/");
  // a trailing slash leaves one empty last segment; an empty one anywhere else is `//`
  if (segments.at(-1) === "") segments.pop();
  for (const segment of segments) {
    if (!SEGMENT.test(segment)) return "/";
    let decoded: string;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      return "/";
    }
    // what the browser and the router resolve must be what was checked
    if (decoded === "." || decoded === ".." || /[/\\]/.test(decoded)) return "/";
  }
  return value;
}
